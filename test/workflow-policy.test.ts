import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { directory } from './support/harness.js';

const script = fileURLToPath(new URL('../../scripts/verify-workflows.mjs', import.meta.url));

test('a job that can write installs no dependencies', () => {
  const job = (scope: string) => `
  ${scope}:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    permissions:
      ${scope}: write
    steps:
      - run: npm ci --ignore-scripts
`;
  const root = directory({
    '.github/workflows/release.yml': `permissions: {}\nconcurrency:\n  group: release\njobs:${job('contents')}${job('packages')}`,
  });
  const result = spawnSync(process.execPath, [script, root], { encoding: 'utf8' });
  assert.notEqual(result.status, 0);
  for (const scope of ['contents', 'packages']) {
    const expected = `release.yml:${scope}: a job with ${scope}: write must not run: npm ci`;
    assert.ok(result.stderr.includes(expected), `${expected}\n${result.stderr}`);
  }
});

test('a job may call a pinned workflow that only reads and receives no secrets', () => {
  const check = (call: object) => {
    const root = directory({
      '.github/workflows/docs.yml': JSON.stringify({
        permissions: {},
        concurrency: { group: 'docs' },
        jobs: { docs: call },
      }),
    });
    return spawnSync(process.execPath, [script, root], { encoding: 'utf8' });
  };
  const uses = `owner/repository/.github/workflows/check.yml@${'a'.repeat(40)}`;
  const call = { uses, permissions: { contents: 'read' } };
  const accepted = check(call);
  assert.equal(accepted.status, 0, accepted.stderr);
  const cases: [object, RegExp][] = [
    [{ ...call, uses: uses.replace(/@.*/, '@main') }, /must use a complete commit SHA/],
    [{ ...call, steps: [] }, /must not have steps/],
    [{ uses }, /permissions must be an explicit mapping/],
    [{ ...call, permissions: { contents: 'write' } }, /may only read/],
    [{ ...call, secrets: 'inherit' }, /must not pass secrets/],
  ];
  for (const [rejected, expected] of cases) {
    const result = check(rejected);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, expected);
  }
});
