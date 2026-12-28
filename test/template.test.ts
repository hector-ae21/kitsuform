import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parseAllDocuments } from 'yaml';
import { directory } from './support/harness.js';

interface Job {
  readonly script: readonly string[];
  readonly artifacts: Readonly<Record<string, unknown>>;
}

const template = readFileSync(
  fileURLToPath(new URL('../../templates/plan.yml', import.meta.url)),
  'utf8',
);
const [inputs] = parseAllDocuments(template).map((document) => document.toJS() as unknown) as [
  { readonly spec: { readonly inputs: { readonly version: { readonly default: string } } } },
];
const manifest = JSON.parse(
  readFileSync(fileURLToPath(new URL('../../package.json', import.meta.url)), 'utf8'),
) as { readonly version: string };
const job = parseAllDocuments(template)[1]?.toJS() as Record<'kitsuform-plan', Job>;
const { script, artifacts } = job['kitsuform-plan'];
const [, shipped = ''] = /<<'SCRIPT'\n([\s\S]*?)\nSCRIPT\n/.exec(script[0] ?? '') ?? [];

interface Sent {
  readonly method: string;
  readonly path: string;
  readonly body: string;
}

const change = (id: string, risk: string, to: unknown = 'x') => ({
  id,
  action: 'update',
  risk,
  from: null,
  to,
});

test('installs by default the version it is published with', () => {
  assert.equal(inputs.spec.inputs.version.default, manifest.version);
});

/** Run the script of the comment as the job does, against notes that already exist. */
async function report(changes: unknown[], notes: unknown[] = [], warnings: unknown[] = []) {
  const sent: Sent[] = [];
  const server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      const path = request.url ?? '';
      const text = Buffer.concat(chunks).toString();
      const body = text ? (JSON.parse(text) as { body: string }).body : '';
      sent.push({ method: request.method ?? '', path, body });
      response.end(JSON.stringify(path === '/user' ? { id: 1 } : text ? {} : notes));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  after(() => server.close());
  const groups = [{ group: 'g', result: { changes, blocked: [] } }];
  const plan = { exitCode: 1, groups, warnings };
  const root = directory({ 'kitsuform-plan.json': JSON.stringify(plan) });
  writeFileSync(join(root, 'report.mjs'), shipped);
  const child = spawn(process.execPath, [join(root, 'report.mjs')], {
    env: {
      CI_PROJECT_DIR: root,
      CI_API_V4_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
      CI_MERGE_REQUEST_PROJECT_ID: '5',
      CI_MERGE_REQUEST_IID: '6',
      CI_JOB_URL: 'JOB',
      KITSUFORM_COMMENT_TOKEN: 'comment-token',
    },
  });
  const out: Buffer[] = [];
  child.stdout.on('data', (chunk: Buffer) => out.push(chunk));
  child.stderr.on('data', (chunk: Buffer) => out.push(chunk));
  const code = await new Promise((resolve) => child.on('close', resolve));
  const output = Buffer.concat(out).toString();
  assert.equal(code, 0, output);
  return { written: sent.filter(({ body }) => body), output };
}

test('the comment fences what it shows and escapes what cannot be seen', async () => {
  const hidden = 'a\u202eb\nc';
  const { written, output } = await report([
    change('p#plain', 'normal', 'has ```` ticks'),
    change(`p#labels.${hidden}`, 'sensitive'),
    change('p#gone', 'destructive'),
  ]);
  const body = written[0]?.body ?? '';
  assert.ok(body.includes('\n`````text\n'), body);
  assert.ok(body.endsWith('\n`````'), body);
  assert.ok(body.includes('p#labels.a\\u{202e}b\\u{a}c [sensitive]'), body);
  assert.ok(!body.includes('\u202e'));
  const at = ['p#gone', 'p#labels', 'p#plain'].map((id) => body.indexOf(id));
  assert.deepEqual(
    at,
    [...at].sort((left, right) => left - right),
  );
  assert.equal(output.trim(), 'Plan: 3 changes (1 destructive, 1 sensitive), 0 blocked, 0 errors.');
});

test('the warnings of the plan are in the comment and in the job log', async () => {
  const warning = { code: 'webhooks.not-compared', message: 'A webhook\u202e was not compared.' };
  const changes = [change('p#plain', 'normal'), change('p#gone', 'destructive')];
  const { written, output } = await report(changes, [], [warning]);
  const line = 'Warning [webhooks.not-compared]: A webhook\\u{202e} was not compared.';
  const body = written[0]?.body ?? '';
  const at = ['p#gone', line, 'p#plain'].map((text) => body.indexOf(text));
  assert.ok(at[0]! >= 0 && at[0]! < at[1]! && at[1]! < at[2]!, body);
  assert.ok(output.includes(line), output);
});

test('a comment that does not fit is cut on a line and keeps what matters', async () => {
  const many = Array.from({ length: 2000 }, (_, at) =>
    change(`p#n${at}`, 'normal', 'y'.repeat(90)),
  );
  const { written } = await report([...many, change('p#gone', 'destructive')]);
  const body = written[0]?.body ?? '';
  assert.ok(body.length < 61_000);
  assert.ok(body.includes('p#gone [destructive]'));
  const [, missing] =
    /\n```\n\n(\d+) more lines are not shown\. The whole plan is in /.exec(body) ?? [];
  const shown = body.split('\n').filter((line) => line.startsWith('update '));
  assert.equal(shown.length + Number(missing), 2001);
  assert.ok(shown.every((line) => line.includes(' -> "')));
});

test('a note of somebody else with the marker is left alone', async () => {
  const marker = '<!-- kitsuform-plan -->';
  const theirs = { id: 9, author: { id: 2 }, body: marker };
  const first = await report([], [theirs]);
  assert.deepEqual(
    first.written.map(({ method, path }) => [method, path]),
    [['POST', '/projects/5/merge_requests/6/notes']],
  );
  const again = await report([], [theirs, { id: 10, author: { id: 1 }, body: marker }]);
  assert.deepEqual(
    again.written.map(({ method, path }) => [method, path]),
    [['PUT', '/projects/5/merge_requests/6/notes/10']],
  );
});

test('the job installs without the variables of the job and prints no plan', () => {
  const text = script[0] ?? '';
  assert.ok(shipped.includes('kitsuform-plan'));
  assert.ok(text.includes('env -i PATH="$PATH" HOME="$HOME"'));
  for (const name of ['NODE_EXTRA_CA_CERTS', 'npm_config_cafile', 'NPM_CONFIG_CAFILE']) {
    assert.ok(text.includes(`\${${name}:+"${name}=$${name}"}`), name);
  }
  assert.ok(text.includes('--allow-missing-values'));
  assert.ok(!text.includes('cat "$CI_PROJECT_DIR'));
  assert.equal(artifacts['access'], 'developer');
});
