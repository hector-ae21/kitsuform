/** Running the command line in process, checking what must hold of every run. */

import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after } from 'node:test';
import { Ajv } from 'ajv';
import { main } from '../../src/cli.js';
import { outputSchema } from '../../src/report/schema.js';
import type { ReportDocument } from '../../src/types/index.js';
import { FakeGitLab, RUNNERS_TOKEN, TOKEN } from './fake-gitlab.js';

const validate = new Ajv({ allowUnionTypes: true }).compile(outputSchema());

/** A temporary directory with the given files, removed after the tests of the file. */
export function directory(files: Record<string, string> = {}): string {
  const root = mkdtempSync(join(tmpdir(), 'kitsuform-test-'));
  after(() => rmSync(root, { recursive: true, force: true }));
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(join(root, name), content);
  }
  return root;
}

/** Write a policy and give its path. */
export function policy(content: string): string {
  return join(directory({ 'kitsuform.yml': content }), 'kitsuform.yml');
}

/** A started fake server, closed after the tests of the file. */
export async function fakeGitLab(prefix = ''): Promise<FakeGitLab> {
  const fake = await new FakeGitLab(prefix).start();
  after(() => fake.close());
  return fake;
}

export interface Run {
  code: number;
  stdout: string;
  stderr: string;
}

export interface Settings {
  env?: Record<string, string | undefined>;
  now?: number;
  /** Answers to the questions, in order. Without it there is no terminal. */
  ask?: (question: string) => Promise<string>;
}

/** Run a command against a fake server. No output may hold a secret. */
export async function run(
  argv: string[],
  fake?: FakeGitLab,
  { env, now, ask }: Settings = {},
): Promise<Run> {
  const out: string[] = [];
  const err: string[] = [];
  const code = await main(argv, {
    env: env ?? { KITSUFORM_HOST: fake?.url, KITSUFORM_TOKEN: TOKEN },
    stdout: (text) => out.push(text),
    stderr: (text) => err.push(text),
    ...(now === undefined ? {} : { now: () => now }),
    ...(ask ? { ask } : {}),
  });
  const result = { code, stdout: out.join('\n'), stderr: err.join('\n') };
  assertNoSecrets(result.stdout + result.stderr);
  return result;
}

export function assertNoSecrets(output: string): void {
  assert.ok(!output.includes(TOKEN), 'the output holds the token');
  assert.ok(!output.includes(RUNNERS_TOKEN), 'the output holds a runners token');
}

/** Run with `--format json` and check the document against the published schema. */
export async function runJson(
  argv: string[],
  fake?: FakeGitLab,
  settings?: Settings,
): Promise<Run & { document: ReportDocument }> {
  const result = await run([...argv, '--format', 'json'], fake, settings);
  const document = JSON.parse(result.stdout) as ReportDocument;
  assert.ok(validate(document), JSON.stringify(validate.errors));
  assert.equal(document.exitCode, result.code);
  return { ...result, document };
}
