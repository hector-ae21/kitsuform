import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { directory } from './support/harness.js';

/** Run the command with the reader of one of its output streams already gone. */
function unread(argv: string[], closed: 'stdout' | 'stderr') {
  const child = spawn(process.execPath, [resolve('bin/kitsuform.js'), ...argv], {
    cwd: directory(),
    env: process.env,
    timeout: 30_000,
  });
  let stderr = '';
  child.stderr.on('data', (chunk) => (stderr += String(chunk)));
  child[closed].destroy();
  return new Promise<{ code: number | null; stderr: string }>((done) => {
    child.on('close', (code) => done({ code, stderr }));
  });
}

test('a reader that closes standard output ends the command quietly', async () => {
  assert.deepEqual(await unread(['--help'], 'stdout'), { code: 0, stderr: '' });
});

test('a reader that closes standard error leaves the exit code as it is', async () => {
  assert.equal((await unread(['nope'], 'stderr')).code, 2);
});
