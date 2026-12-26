import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as library from '../src/index.js';
import { TOKEN } from './support/fake-gitlab.js';
import { assertNoSecrets, fakeGitLab, policy } from './support/harness.js';

const bin = fileURLToPath(new URL('../../bin/kitsuform.js', import.meta.url));

/** Run the published executable. */
function cli(
  argv: string[],
  env: Record<string, string>,
): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const child = execFile(
      process.execPath,
      [bin, ...argv],
      { env: { ...process.env, NODE_V8_COVERAGE: '', ...env } },
      (_error, stdout, stderr) => {
        assertNoSecrets(stdout + stderr);
        resolve({ code: child.exitCode ?? -1, stdout, stderr });
      },
    );
  });
}

test('the executable plans against a server and sets the exit code', async () => {
  const fake = await fakeGitLab();
  fake.project('g/p', { merge_method: 'merge' });
  const file = policy('version: 1\ngroups:\n  g:\n    defaults:\n      merge: {method: ff}\n');
  const env = { KITSUFORM_HOST: fake.url, KITSUFORM_TOKEN: TOKEN };

  const planned = await cli(['plan', '--config', file, '--format', 'json'], env);
  assert.equal(planned.code, 1, planned.stderr);
  assert.equal(JSON.parse(planned.stdout).groups[0].result.changes[0].to, 'ff');

  const text = await cli(['plan', '--config', file], env);
  assert.equal(text.code, 1);
  assert.match(text.stdout, /merge\.method: "merge" -> "ff"/);

  assert.equal((await cli(['config', 'validate', '--config', file], {})).code, 0);
  assert.equal((await cli(['--version'], {})).stdout.trim(), '0.5.0');
  assert.equal((await cli(['nope'], {})).code, 2);
});

test('the library exports loading and planning', () => {
  assert.equal(typeof library.loadConfig, 'function');
  assert.equal(typeof library.planGroups, 'function');
});
