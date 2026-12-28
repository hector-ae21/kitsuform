import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { planGroups } from '../src/plan/groups.js';
import { loadConfig } from '../src/config/load.js';
import { defaults, world } from './support/apply-world.js';
import { TOKEN } from './support/fake-gitlab.js';
import { directory, fakeGitLab, policy, run, runJson } from './support/harness.js';

test('what the library returns holds neither the token nor a value of the policy', async () => {
  const { fake } = await world({ description: `uses held-value-0123 and ${TOKEN}` });
  const file = policy(
    [
      'version: 1',
      'groups:',
      '  g:',
      '    defaults:',
      '      general: { description: new }',
      '      variables: [{ key: A, value_from: V }]',
      '',
    ].join('\n'),
  );
  const env = { V: 'held-value-0123' };
  const plans = await planGroups({
    config: loadConfig(file),
    host: fake.url,
    token: TOKEN,
    env,
  });
  const returned = JSON.stringify(plans);
  assert.ok(plans.groups[0]!.result!.changes.length > 0);
  assert.ok(!returned.includes('held-value-0123') && !returned.includes(TOKEN), returned);
});

test('the library refuses a concurrency it cannot keep to', { timeout: 10_000 }, async () => {
  const { fake } = await world();
  const config = loadConfig(defaults('merge: { method: ff }'));
  const connection = { config, host: fake.url, token: TOKEN, env: {} };
  for (const concurrency of [0, -1, 1.5, 17, Number.NaN, Number.POSITIVE_INFINITY]) {
    await assert.rejects(planGroups({ ...connection, concurrency }), {
      name: 'KitsuformError',
      code: 'usage.invalid-value',
      message: '"concurrency" must be a whole number from 1 to 16.',
    });
  }
  assert.equal(fake.requests.length, 0);
  for (const concurrency of [1, 16]) await planGroups({ ...connection, concurrency });
});

test('a run that fails after connecting keeps its warnings', async () => {
  const { fake } = await world();
  fake.metadata = { version: '17.0.0', enterprise: false };
  const taken = directory({ 'taken.yml': 'kept' });
  const file = defaults('merge: { method: ff }');
  const planned = await runJson(['plan', '--config', file, '--out', taken], fake);
  assert.equal(planned.document.error?.code, 'plan.unwritable');
  assert.deepEqual(
    planned.document.warnings.map((warning) => warning.code),
    ['instance.unsupported-version'],
  );
  assert.match(planned.stderr, /instance\.unsupported-version/);

  const written = await run(['init', '--group', 'g', '--out', `${taken}/taken.yml`], fake);
  assert.equal(written.code, 2, written.stderr);
  assert.match(written.stderr, /instance\.unsupported-version/);
});

test('the live test creates groups in turn and counts what a stopped part left out', async () => {
  const fake = await fakeGitLab();
  fake.force = ({ method, path }) =>
    method === 'POST' && path === '/groups' ? { status: 500, body: {} } : undefined;
  const script = fileURLToPath(new URL('../../scripts/live-test.mjs', import.meta.url));
  const env = { KITSUFORM_HOST: fake.url, KITSUFORM_TOKEN: TOKEN, NODE_V8_COVERAGE: '' };
  const { code, output } = await new Promise<{ code: number | null; output: string }>((resolve) => {
    const child = execFile(
      process.execPath,
      [script],
      { env: { ...process.env, ...env } },
      (_error, stdout, stderr) => resolve({ code: child.exitCode, output: stdout + stderr }),
    );
  });
  assert.equal(code, 1, output);
  assert.match(output, /STOPPED: the secrets run.*14 of its checks were left out/);
  assert.match(output, /0 checks, 3 failed, 63 left out\./);
});
