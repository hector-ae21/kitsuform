import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { copyFileSync, readFileSync, utimesSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Ajv } from 'ajv';
import type { ReportDocument } from '../src/types/index.js';
import { directory } from './support/harness.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const schema = JSON.parse(readFileSync(join(root, 'schema/output.schema.json'), 'utf8')) as object;
const validate = new Ajv({ allowUnionTypes: true }).compile(schema);

/**
 * A copy of the executable beside the given files, run as `plan --format json`.
 *
 * @param files - What the copied package holds besides the executable.
 * @param node - Arguments to Node before the executable.
 */
async function start(files: Record<string, string>, node: string[] = [], old?: string) {
  const manifest = readFileSync(join(root, 'package.json'), 'utf8');
  const program = ['bin/kitsuform.js', 'bin/closed-pipe.js', 'bin/refusal.js'];
  const copy = directory({
    'package.json': manifest,
    ...Object.fromEntries(program.map((file) => [file, ''])),
    ...files,
  });
  for (const file of program) copyFileSync(join(root, file), join(copy, file));
  if (old) utimesSync(join(copy, old), new Date(0), new Date(0));
  return new Promise<{ code: number | null; stdout: string }>((resolve) => {
    const child = execFile(
      process.execPath,
      [...node, join(copy, 'bin/kitsuform.js'), 'plan', '--format', 'json'],
      { env: { ...process.env, NODE_V8_COVERAGE: '' } },
      (_error, stdout) => resolve({ code: child.exitCode, stdout }),
    );
  });
}

test('a run that cannot start still writes a document of the published schema', async () => {
  const older = `Object.defineProperty(process.versions, 'node', { value: '22.0.0' });`;
  const preload = directory({ 'older.mjs': older });
  const built = { 'dist/cli.js': 'export const main = async () => 0;' };
  const cases = [
    {
      code: 'run.unsupported-node',
      exit: 2,
      run: () => start(built, ['--import', pathToFileURL(join(preload, 'older.mjs')).href]),
    },
    {
      code: 'run.stale-build',
      exit: 2,
      run: () => start({ ...built, 'src/cli.ts': '' }, [], 'dist/cli.js'),
    },
    { code: 'run.unexpected', exit: 5, run: () => start({}) },
  ];
  for (const { code, exit, run } of cases) {
    const done = await run();
    assert.equal(done.code, exit, done.stdout);
    const document = JSON.parse(done.stdout) as ReportDocument;
    assert.equal(document.error?.code, code);
    assert.ok(validate(document), `${code}: ${JSON.stringify(validate.errors)}`);
  }
});
