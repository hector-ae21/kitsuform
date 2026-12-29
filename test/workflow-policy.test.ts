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
