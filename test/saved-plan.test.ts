import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { Ajv } from 'ajv';
import { planSchema } from '../src/report/schema.js';
import { apply, defaults, world, writes } from './support/apply-world.js';
import { directory, run, runJson } from './support/harness.js';

const POLICY = 'merge: {method: ff}\nlabels: [{name: bug, color: red}]';

async function saved(extra: string[] = [], now?: number) {
  const found = await world();
  const config = defaults(POLICY);
  const file = join(directory(), 'plan.json');
  const settings = now === undefined ? {} : { now };
  const planned = await run(
    ['plan', '--config', config, '--out', file, ...extra],
    found.fake,
    settings,
  );
  assert.equal(planned.code, 1, planned.stderr);
  const content = () => JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
  const use = (options: string[] = [], source = config) =>
    apply(found.fake, source, ['--plan', file, '--yes', ...options], settings);
  return { ...found, config, file, content, use };
}

test('a saved plan follows its schema, holds no secret and applies', async () => {
  const { fake, file, content, use } = await saved();
  const validate = new Ajv({ allowUnionTypes: true }).compile(planSchema());
  assert.ok(validate(content()), JSON.stringify(validate.errors));
  assert.doesNotMatch(readFileSync(file, 'utf8'), /token-of-the-fake|made-up-runners/);
  if (process.platform !== 'win32') assert.equal(statSync(file).mode & 0o777, 0o600);
  const applied = await use();
  assert.equal(applied.code, 0, applied.stdout);
  assert.equal(writes(fake).length, 2);
});

test('a saved plan is refused as a whole when anything differs', async () => {
  const refused = async (
    change: (found: Awaited<ReturnType<typeof saved>>) => void,
    code: string,
    source?: string,
  ) => {
    const found = await saved();
    change(found);
    const result = await found.use([], source);
    assert.equal(result.code, 2, result.stdout);
    assert.equal(result.document.error?.code, code, result.stdout);
    assert.equal(writes(found.fake).length, 0);
  };

  await refused(({ project }) => (project['merge_method'] = 'rebase_merge'), 'plan.stale');
  await refused(({ fake }) => (fake.tokenFacts['user_id'] = 8), 'plan.mismatch');
  await refused(() => undefined, 'plan.mismatch', defaults('merge: {method: merge}'));
  await refused(({ file }) => writeFileSync(file, '{'), 'plan.invalid');
  await refused(({ file }) => writeFileSync(file, ' '.repeat(6 * 1024 * 1024)), 'plan.invalid');
  await refused(({ file, content }) => {
    writeFileSync(file, JSON.stringify({ ...content(), extra: true }));
  }, 'plan.invalid');
  await refused(({ file, content }) => {
    writeFileSync(file, JSON.stringify({ ...content(), kitsuformVersion: '0.0.0' }));
  }, 'plan.mismatch');
});

test('a saved plan expires, and only a complete one is saved', async () => {
  const now = Date.parse('2026-12-25T10:00:00Z');
  const found = await saved(['--expires-in', '1'], now);
  const late = await apply(found.fake, found.config, ['--plan', found.file, '--yes'], {
    now: now + 120_000,
  });
  assert.equal(late.document.error?.code, 'plan.expired');

  const config = defaults(POLICY);
  const file = join(directory(), 'plan.json');
  found.fake.force = ({ path }) => (/^\/projects\/\d+$/.test(path) ? { status: 403 } : undefined);
  const partial = await run(['plan', '--config', config, '--out', file], found.fake);
  assert.match(partial.stderr, /not saved/);
  assert.throws(() => statSync(file));
});

test('a plan is not written over anything but a file, nor mixed with selectors', async () => {
  const { fake } = await world();
  const config = defaults(POLICY);
  const target = join(directory(), 'plan.json');
  mkdirSync(target);
  const written = await runJson(['plan', '--config', config, '--out', target], fake);
  assert.equal(written.document.error?.code, 'plan.unwritable');

  for (const argv of [
    ['apply', '--plan', 'p.json', '--group', 'g'],
    ['apply', '--plan', 'p.json', '--project', 'p'],
    ['plan', '--expires-in', '5'],
    ['plan', '--out', 'p.json', '--expires-in', '0'],
    ['plan', '--allow-destructive'],
  ]) {
    assert.equal((await run(argv, fake)).code, 2, argv.join(' '));
  }
});
