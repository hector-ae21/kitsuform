/**
 * What stays the same in 1.x, recorded in `fixtures/contract/1.0`. An addition
 * passes; a removal or an incompatible change fails.
 *
 * The recorded files are written only when `UPDATE_CONTRACT=1` is set outside
 * CI. `policy.yml` is written by hand.
 */

import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { CODES } from '../src/codes.js';
import { readPolicy } from '../src/config/load.js';
import { configSchema } from '../src/config/schema.js';
import { firstProblem } from '../src/plan/json-schema.js';
import type { Schema as Checked } from '../src/plan/json-schema.js';
import { readSavedPlan } from '../src/plan/saved.js';
import { outputSchema, planSchema } from '../src/report/schema.js';
import { compareSchemas } from './support/contract-schema.js';
import type { Direction, Schema } from './support/contract-schema.js';
import {
  compareApi,
  compareCli,
  compareCodes,
  compareComponent,
  compareExits,
  parses,
  recordApi,
  recordCli,
  recordComponent,
  recordExits,
} from './support/contract-surface.js';
import type { CliRecord, Export, Input } from './support/contract-surface.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const FIXTURES = join(root, 'test/fixtures/contract/1.0');
const UPDATE = process.env['UPDATE_CONTRACT'] === '1' && !process.env['CI'];

const INVOCATIONS = [
  'plan',
  'plan --config f --host https://h --group a --group b --project p --type t --concurrency 16',
  'plan --format json --rotate-secrets --allow-missing-values',
  'plan --out f --expires-in 10080',
  'apply --config f --yes --allow-destructive --rotate-secrets --group a --format text',
  'apply --plan f --yes',
  'audit --config f --group a --project p --type t --format json --concurrency 1',
  'config validate --config f --format json',
  'inspect config --group a --format json',
  'inspect config --project a/b --config f',
  'inspect instance --host https://h --format json',
  'init --group a --out f --host https://h --concurrency 2',
  '--help',
  '-h',
  '--version',
  '-v',
].map((line) => line.split(' '));

const read = <T>(name: string): T => JSON.parse(readFileSync(join(FIXTURES, name), 'utf8')) as T;

/** The recorded form of one contract, written first when recording. */
function recorded<T>(name: string, current: T): T {
  if (UPDATE) {
    mkdirSync(FIXTURES, { recursive: true });
    writeFileSync(join(FIXTURES, name), `${JSON.stringify(current, null, 2)}\n`);
  }
  return read<T>(name);
}

const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** A change of a copy of what is generated now. */
const changed = <T>(value: T, change: (held: Record<string, never>) => void): T => {
  const held = copy(value);
  change(held as Record<string, never>);
  return held;
};

type Loose = Record<string, any>;
/* eslint-disable-next-line */
const loose = (value: unknown): Loose => value as Loose;

const SCHEMAS: [string, () => unknown, Direction[]][] = [
  ['config.schema.json', configSchema, ['writer']],
  ['output.schema.json', outputSchema, ['reader']],
  ['plan.schema.json', planSchema, ['writer', 'reader']],
];

describe('the published schemas', () => {
  for (const [name, generate, directions] of SCHEMAS) {
    test(`${name} keeps what 1.0 published`, () => {
      const current = copy(generate()) as Schema;
      const before = recorded(name, current);
      for (const direction of directions) {
        assert.deepEqual(compareSchemas(before, current, direction), []);
      }
    });
  }

  const mutate = (name: string, change: (schema: Loose) => void, direction: Direction) => {
    const before = read<Schema>(name);
    return compareSchemas(
      before,
      changed(before, (held) => change(loose(held))),
      direction,
    );
  };

  test('a removed or tightened configuration key fails, and a new one passes', () => {
    const file = (schema: Loose) => schema['properties'];
    const group = (schema: Loose) => file(schema).groups.additionalProperties.properties;
    for (const change of [
      (schema: Loose) => delete file(schema).imports,
      (schema: Loose) => delete group(schema).audit,
      (schema: Loose) => group(schema).members.anyOf.pop(),
      (schema: Loose) => (schema['required'] = ['version', 'groups']),
      (schema: Loose) => (file(schema).version = { const: 2 }),
      (schema: Loose) => (group(schema).audit.properties.max_topics.maximum = 10),
      (schema: Loose) => (group(schema).audit.properties.max_topics.type = 'string'),
    ]) {
      assert.notDeepEqual(mutate('config.schema.json', change, 'writer'), [], String(change));
    }
    const added = (schema: Loose) => {
      group(schema).added = { type: 'string' };
      group(schema).audit.properties.more = { type: 'boolean' };
    };
    assert.deepEqual(mutate('config.schema.json', added, 'writer'), []);
  });

  const plan = (schema: Loose) => schema['properties'].groups.items.anyOf;
  const report = (schema: Loose) =>
    schema['properties'].groups.items.properties.result.anyOf[0].properties.changes.items;

  test('a removed or widened output field fails, and a new field or code passes', () => {
    assert.equal(plan(loose(read<Schema>('output.schema.json'))), undefined);
    for (const change of [
      (schema: Loose) => delete report(schema).properties.risk,
      (schema: Loose) => report(schema).properties.risk.enum.push('unheard'),
      (schema: Loose) => (report(schema).required = []),
      (schema: Loose) => (report(schema).properties.path = { type: ['string', 'null'] }),
      (schema: Loose) => delete schema['properties'].exitCode,
      (schema: Loose) => schema['properties'].groups.items.properties.result.anyOf.pop(),
    ]) {
      assert.notDeepEqual(mutate('output.schema.json', change, 'reader'), [], String(change));
    }
    const added = (schema: Loose) => {
      report(schema).properties.more = { type: 'string' };
      const results = schema['properties'].groups.items.properties.result.anyOf;
      results[0].properties.blocked.items.properties.code.enum.push('conflict.new');
    };
    assert.deepEqual(mutate('output.schema.json', added, 'reader'), []);
  });

  test('a removed field of a saved plan fails in either direction', () => {
    const change = (schema: Loose) =>
      delete schema['properties'].groups.items.properties.changes.items.properties.identity;
    assert.notDeepEqual(mutate('plan.schema.json', change, 'writer'), []);
    assert.notDeepEqual(mutate('plan.schema.json', change, 'reader'), []);
  });
});

describe('the command line', () => {
  const current = () => recordCli(INVOCATIONS);

  test('commands, options, defaults and variables are those of 1.0', () => {
    assert.deepEqual(compareCli(recorded('cli.json', current()), current()), []);
    for (const argv of recorded<CliRecord>('cli.json', current()).invocations) {
      assert.ok(parses(argv), argv.join(' '));
    }
  });

  test('a removal or an incompatible change fails, and an addition passes', () => {
    const before = recorded<CliRecord>('cli.json', current());
    const found = (change: (held: Loose) => void) =>
      compareCli(
        before,
        changed(current(), (held) => change(loose(held))),
      );
    for (const change of [
      (held: Loose) => delete held['commands'].audit,
      (held: Loose) => held['commands'].plan.pop(),
      (held: Loose) => delete held['options'].yes,
      (held: Loose) => delete held['options'].help.short,
      (held: Loose) => (held['options'].yes.value = '<answer>'),
      (held: Loose) => (held['options'].format.value = 'text|yaml'),
      (held: Loose) => (held['defaults'].config = 'other.yml'),
      (held: Loose) => (held['limits'].concurrency = 8),
      (held: Loose) => held['environment'].pop(),
      (held: Loose) => held['scopes'].pop(),
      (held: Loose) => held['invocations'].pop(),
    ]) {
      assert.notDeepEqual(found(change), [], String(change));
    }
    assert.deepEqual(
      found((held) => {
        held['commands'].status = [];
        held['commands'].plan.push('more');
        held['options'].more = {};
        held['options'].format.value = 'text|json|yaml';
      }),
      [],
    );
    assert.equal(parses(['plan', '--unheard']), false);
  });
});

describe('exit codes and diagnostic codes', () => {
  test('every situation exits as it did in 1.0', () => {
    const before = recorded('exits.json', recordExits());
    assert.deepEqual(compareExits(before, recordExits()), []);
    assert.notDeepEqual(compareExits(before, { ...recordExits(), 'declined change': 4 }), []);
    assert.deepEqual(compareExits(before, { ...recordExits(), 'a new situation': 4 }), []);
  });

  test('every code of 1.0 is still there', () => {
    const before = recorded<string[]>('codes.json', [...CODES]);
    assert.deepEqual(compareCodes(before, CODES), []);
    assert.notDeepEqual(compareCodes(before, CODES.slice(1)), []);
    assert.deepEqual(compareCodes(before, [...CODES, 'conflict.new']), []);
  });

  /** The literals of the source and the executable that have the form of a code. */
  function written(): Set<string> {
    const found = new Set<string>();
    const areas = [...new Set(CODES.map((code) => code.slice(0, code.indexOf('.'))))].join('|');
    const files = ['src', 'bin'].flatMap((name) => {
      const folder = resolve(root, name);
      const held = readdirSync(folder, { recursive: true, encoding: 'utf8' });
      return held.map((file) => join(folder, file));
    });
    for (const file of files) {
      if (!/\.[jt]s$/.test(file) || file.endsWith('codes.ts')) continue;
      const text = readFileSync(file, 'utf8');
      for (const [, code] of text.matchAll(new RegExp(`['[]((?:${areas})\\.[a-z-]+)['\\]]`, 'g'))) {
        found.add(code!);
      }
      for (const [, reason] of text.matchAll(/\busage\([^;]*?'([a-z-]+)'\)/g)) {
        found.add(`usage.${reason}`);
      }
    }
    for (const kind of Object.keys(recordExits())) {
      if (kind.startsWith('request ')) found.add(`gitlab.${kind.slice('request '.length)}`);
    }
    return found;
  }

  test('the registry lists exactly the codes of the source and the executable', () => {
    assert.deepEqual([...written()].sort(), [...CODES].sort());
  });
});

describe('the CI/CD component', () => {
  const current = () => recordComponent(readFileSync(join(root, 'templates/plan.yml'), 'utf8'));

  test('its inputs are those of 1.0', () => {
    assert.deepEqual(compareComponent(recorded('component.json', current()), current()), []);
  });

  test('a removed or newly required input fails, and an optional one passes', () => {
    const before = recorded<Record<string, Input>>('component.json', current());
    const found = (change: (held: Loose) => void) =>
      compareComponent(
        before,
        changed(current(), (held) => change(loose(held))),
      );
    for (const change of [
      (held: Loose) => delete held['args'],
      (held: Loose) => (held['image'].required = true),
      (held: Loose) => (held['config'].default = 'other.yml'),
      (held: Loose) => delete held['version'].regex,
      (held: Loose) => (held['token'] = { required: true }),
    ]) {
      assert.notDeepEqual(found(change), [], String(change));
    }
    assert.deepEqual(
      found((held) => (held['more'] = { required: false })),
      [],
    );
  });
});

describe('the library', () => {
  const current = () => recordApi(resolve(root, 'dist/index.d.ts'));

  test('what the package root exports is kept', () => {
    const now = current();
    const before = recorded<Record<string, Export>>('api.json', now);
    assert.deepEqual(compareApi(before, now), []);

    const found = (change: (held: Loose) => void) =>
      compareApi(
        before,
        changed(now, (held) => change(loose(held))),
      );
    for (const change of [
      (held: Loose) => delete held['planGroups'],
      (held: Loose) => delete held['Change'].members.risk,
      (held: Loose) => (held['Change'].members.risk.type = '"normal"'),
      (held: Loose) => (held['RunOptions'].members.more = { type: 'string', optional: false }),
      (held: Loose) => (held['RunOptions'].members.config.optional = true),
      (held: Loose) => delete held['loadConfig'].members['(0) path'],
      (held: Loose) => (held['loadConfig'].returns = 'string'),
    ]) {
      assert.notDeepEqual(found(change), [], String(change));
    }
    assert.deepEqual(
      found((held) => {
        held['Added'] = { kind: 'type', members: {} };
        held['Change'].members.more = { type: 'string', optional: false };
        held['RunOptions'].members.more = { type: 'string', optional: true };
        held['Risk'].returns += ' | "unheard"';
      }),
      [],
    );
  });
});

/** The keys a schema names, at any depth. */
function keysOf(schema: unknown): string[] {
  if (typeof schema !== 'object' || schema === null) return [];
  const own = Object.keys(loose(schema)['properties'] ?? {});
  return [...own, ...Object.values(schema).flatMap(keysOf)];
}

/** The keys a document writes, at any depth. */
function writtenKeys(value: unknown): string[] {
  if (typeof value !== 'object' || value === null) return [];
  const own = Array.isArray(value) ? [] : Object.keys(value);
  return [...own, ...Object.values(value).flatMap(writtenKeys)];
}

describe('files written with 1.0', () => {
  test('its policy still loads, and it writes every key of 1.0', () => {
    const path = join(FIXTURES, 'policy.yml');
    const config = readPolicy(path, Date.parse('2026-01-01'));
    assert.equal(config.groups.length, 1);
    const written = new Set(writtenKeys(parse(readFileSync(path, 'utf8'))));
    const schema = read<Schema>('config.schema.json');
    assert.deepEqual(
      [...new Set(keysOf(schema))].filter((key) => !written.has(key)),
      [],
    );
  });

  test('its saved plan is still read', () => {
    const path = join(FIXTURES, 'plan.json');
    const plan = readSavedPlan(path);
    assert.equal(plan.kitsuformVersion, '1.0.0');
    assert.ok(plan.groups[0]?.changes.some((change) => change.identity));
    const narrower = changed(copy(planSchema()), (held) => {
      delete loose(held)['properties'].selectors.properties.groups;
    });
    assert.notEqual(firstProblem(narrower as Checked, plan), undefined);
  });
});
