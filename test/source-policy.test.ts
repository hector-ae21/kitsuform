import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { directory } from './support/harness.js';

const script = fileURLToPath(new URL('../../scripts/verify-source-policy.mjs', import.meta.url));

test('reserved names, comments and private references are refused', () => {
  const root = directory({
    'src/commands/bad.ts': 'console.log(1);\nprocess.stdout.write("");\n',
    'src/plan/bad.ts': 'await fetch("x");\n// note\n',
    'src/gitlab/client.ts': 'await fetch("x");\n',
    'docs/bad.md': `see .${'codex'}/notes\n`,
  });
  const result = spawnSync(process.execPath, [script, root], { encoding: 'utf8' });
  assert.notEqual(result.status, 0);
  for (const expected of [
    'src/commands/bad.ts:1:1: "console"',
    '"stdout" is reserved',
    'src/plan/bad.ts:1:7: "fetch" is reserved',
    'only TSDoc block comments',
    'docs/bad.md: references private planning material',
  ]) {
    assert.ok(result.stderr.includes(expected), `${expected}\n${result.stderr}`);
  }
  assert.ok(!result.stderr.includes('src/gitlab/client.ts:'));
});
