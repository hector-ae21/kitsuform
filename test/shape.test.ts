import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Ajv } from 'ajv';
import { loadConfig } from '../src/config/load.js';
import { configSchema } from '../src/config/schema.js';
import { ALL_SETTINGS, SETTINGS } from '../src/config/shape.js';
import { planGroups } from '../src/plan/groups.js';
import type { SettingShape, SettingValue } from '../src/types/index.js';
import { TOKEN } from './support/fake-gitlab.js';
import { fakeGitLab, policy } from './support/harness.js';

/** A value to ask for, what GitLab holds when it matches, and when it does not. */
function samples(shape: SettingShape): [SettingValue, unknown, unknown] {
  switch (shape.kind) {
    case 'boolean':
      return shape.encoding ? [true, shape.encoding.on, shape.encoding.off] : [true, true, false];
    case 'choice':
      return [shape.values[0]!, shape.values[0], shape.values[1]];
    case 'integer':
      return [shape.maximum, shape.maximum, shape.minimum];
    case 'texts':
      return [['api', 'Web', 'API'], ['web', 'api'], ['other']];
    default:
      return ['wanted', 'wanted', 'held'];
  }
}

/** The whole `defaults` block, one value per key. */
function everySetting(): Record<string, Record<string, SettingValue>> {
  return Object.fromEntries(
    Object.entries(SETTINGS).map(([section, fields]) => [
      section,
      Object.fromEntries(Object.entries(fields).map(([name, shape]) => [name, samples(shape)[0]])),
    ]),
  );
}

const held = (at: 1 | 2): Record<string, unknown> =>
  Object.fromEntries(ALL_SETTINGS.map(({ shape }) => [shape.attribute, samples(shape)[at]]));

test('every key is compared when equal, different and absent', async () => {
  const fake = await fakeGitLab();
  fake.group('g');
  fake.project('g/equal', held(1));
  fake.project('g/different', held(2));
  fake.project(
    'g/absent',
    {},
    ALL_SETTINGS.map(({ shape }) => shape.attribute),
  );
  const file = policy(JSON.stringify({ version: 1, groups: { g: { defaults: everySetting() } } }));
  const { groups } = await planGroups({
    config: loadConfig(file),
    host: fake.url,
    token: TOKEN,
    env: {},
  });
  const result = groups[0]?.result;
  assert.ok(result, groups[0]?.error?.message);

  const keys = (project: string, entries: readonly { project: string; key: string }[]) =>
    entries.filter((entry) => entry.project === project).map((entry) => entry.key);
  const all = ALL_SETTINGS.map(({ key }) => key);

  assert.deepEqual(keys('g/equal', [...result.changes, ...result.blocked]), []);
  assert.deepEqual(keys('g/different', result.changes), all);
  assert.deepEqual(keys('g/absent', result.blocked), all);
  assert.ok(result.blocked.every((entry) => entry.code === 'unavailable.setting'));
  assert.match(result.blocked[0]!.reason, /19\.7\.0 \(CE, free\)/);
  for (const change of result.changes) {
    assert.equal(change.id, `g/different#${change.key}`);
  }
});

test('the published schema accepts a policy with every key and refuses a typo', () => {
  const check = new Ajv({ strict: false }).compile(configSchema());
  const whole = {
    version: 1,
    host: 'https://gitlab.com',
    imports: ['a.yml'],
    groups: {
      g: {
        audit: {
          require_description: true,
          require_topics: true,
          require_type: true,
          max_topics: 1,
        },
        exclude: ['a/*'],
        defaults: everySetting(),
        types: { service: everySetting() },
        projects: { p: { type: 'service', manage: true, merge: { squash: null } } },
      },
    },
  };
  assert.ok(check(whole), JSON.stringify(check.errors));
  assert.ok(!check({ version: 1, groups: { g: { defaults: { merge: { squahs: 'never' } } } } }));
});
