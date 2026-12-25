import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bridgeName } from '../src/resources/protected-tags/adapter.js';
import {
  apply,
  converges,
  defaults,
  endings,
  isWrite,
  plan,
  world,
} from './support/apply-world.js';
import type { Tag } from './support/fake-resources.js';
import { access } from './support/fake-resources.js';

const rule = (name: string, level: number): Tag => ({ name, create_access_levels: access(level) });

const levelsOf = (tags: readonly Tag[]): [string, number | undefined][] =>
  tags.map((tag) => [tag.name, tag.create_access_levels[0]?.access_level]);

const UPDATE = defaults('protected_tags: [{name: "v*", create: developers}]');

/** The rules never let a tag be open to more than the old rule or the new one. */
function assertGuarded(tags: readonly Tag[], step: string): void {
  assert.ok(tags.length > 0, `${step}: no rule is left`);
  for (const [, level] of levelsOf(tags)) assert.ok([0, 40, 30].includes(level!), step);
}

async function tagged() {
  const found = await world();
  found.state.tags.push(rule('v*', 40));
  return found;
}

const writesOf = (fake: Awaited<ReturnType<typeof tagged>>['fake']) =>
  fake.requests
    .filter(isWrite)
    .map(({ method, path }) => `${method} ${decodeURIComponent(path.split('/').at(-1)!)}`);

const removals = async (...args: Parameters<typeof plan>) =>
  (await plan(...args)).result.changes
    .filter(({ action }) => action === 'delete')
    .map(({ key }) => key.replace('protected_tags.', ''));

test('the temporary rule has two stars or more in a row', () => {
  assert.equal(bridgeName('v*'), 'v**');
  assert.equal(bridgeName('a*b*'), 'a*b**');
  assert.equal(bridgeName('v1'), 'v1**');
  assert.equal(bridgeName('v**'), 'v***');
  assert.equal(bridgeName('*'), '**');
});

test('a tag rule is replaced through a locked temporary rule', async () => {
  const { fake, state } = await tagged();
  state.tags.push(rule('v**', 40));
  await converges(fake, UPDATE);
  assert.deepEqual(levelsOf(state.tags), [
    ['v**', 40],
    ['v*', 30],
  ]);
  assert.deepEqual(writesOf(fake), [
    'POST protected_tags',
    'DELETE v*',
    'POST protected_tags',
    'DELETE v***',
  ]);
});

test('a leftover is used again by the bridge and removed once', async () => {
  const { fake, state } = await tagged();
  state.tags.push(rule('v**', 0));
  const applied = await converges(fake, UPDATE);
  assert.deepEqual(endings(applied.outcomes), [
    'protected_tags.v* applied',
    'protected_tags.v** applied',
  ]);
  assert.deepEqual(writesOf(fake), ['DELETE v*', 'POST protected_tags', 'DELETE v**']);
  assert.deepEqual(levelsOf(state.tags), [['v*', 30]]);
});

test('every leftover goes, whether or not the rule needs a change', async () => {
  for (const level of [30, 40]) {
    const { fake, state } = await world();
    state.tags.push(rule('v*', level), rule('v**', 0), rule('v***', 0));
    assert.deepEqual(await removals(fake, UPDATE), ['v**', 'v***']);
    await converges(fake, UPDATE);
    assert.deepEqual(levelsOf(state.tags), [['v*', 30]]);
  }
});

test('only rules in the exact form, locked and not declared, are leftovers', async () => {
  const { fake, state } = await world();
  state.tags.push(rule('v1', 40), rule('v1*', 0), rule('v1**', 0), rule('r**', 40));
  state.tags.push(rule('r*', 40), rule('k**', 0), rule('k*', 40));
  const file = defaults(`protected_tags:
  - {name: v1, create: maintainers}
  - {name: r*, create: maintainers}
  - {name: k*, create: maintainers}
  - {name: k**, state: absent}`);
  assert.deepEqual(await removals(fake, file), ['k**', 'v1**']);
  await converges(fake, file);
  assert.deepEqual(levelsOf(state.tags), [
    ['v1', 40],
    ['v1*', 0],
    ['r**', 40],
    ['r*', 40],
    ['k*', 40],
  ]);

  const locked = await world();
  locked.state.tags.push(rule('v**', 0), rule('v*', 40));
  const declared = defaults(`protected_tags:
  - {name: v*, create: maintainers}
  - {name: v**, create: no one}`);
  assert.deepEqual(await removals(locked.fake, declared), []);
});

test('a name of stars only, and a leftover two names claim', async () => {
  const all = await world();
  all.state.tags.push(rule('*', 40), rule('**', 0));
  const every = defaults('protected_tags: [{name: "*", create: maintainers}]');
  assert.deepEqual(await removals(all.fake, every), ['**']);
  await converges(all.fake, every);

  const { fake, state } = await world();
  state.tags.push(rule('v**', 0));
  const both = defaults(`protected_tags:
  - {name: v, create: maintainers}
  - {name: v*, create: maintainers}`);
  assert.deepEqual(await removals(fake, both), ['v**']);
  fake.force = ({ method, body }) =>
    method === 'POST' && (body as { name: string }).name === 'v*' ? { status: 422 } : undefined;
  const failed = await apply(fake, both);
  assert.deepEqual(endings(failed.outcomes), [
    'protected_tags.v applied',
    'protected_tags.v* failed gitlab.invalid',
    'protected_tags.v** blocked blocked.prerequisite',
  ]);
  fake.force = () => undefined;
  await converges(fake, both);
  assert.equal(state.tags.length, 2);
});

test('a leftover stays while its rule is not as asked, or cannot be replaced', async () => {
  const { fake, state } = await tagged();
  state.tags.push(rule('v**', 0));
  fake.force = ({ method }) => (method === 'DELETE' ? { status: 403 } : undefined);
  const failed = await apply(fake, UPDATE);
  assert.deepEqual(endings(failed.outcomes), [
    'protected_tags.v* failed gitlab.forbidden',
    'protected_tags.v** blocked blocked.prerequisite',
  ]);
  assert.deepEqual(levelsOf(state.tags), [
    ['v*', 40],
    ['v**', 0],
  ]);

  state.tags[0]!.create_access_levels.push({ access_level: 30, group_id: 4 });
  assert.deepEqual(await removals(fake, UPDATE), []);
});

test('stopping after any request of the bridge leaves it guarded and recoverable', async () => {
  for (let allowed = 0; allowed < 4; allowed += 1) {
    const step = `after ${allowed} writes`;
    const { fake, state } = await tagged();
    let made = 0;
    let stopped = false;
    fake.force = (request) => {
      if (isWrite(request)) {
        stopped ||= made >= allowed;
        made += 1;
      }
      return stopped ? { status: 500, headers: { 'retry-after': '0' } } : undefined;
    };
    const failed = await apply(fake, UPDATE);
    assert.equal(failed.code, 5, step);
    assertGuarded(state.tags, step);

    fake.force = () => undefined;
    await converges(fake, UPDATE);
    assert.deepEqual(levelsOf(state.tags), [['v*', 30]], step);
  }
});

test('a bridge that cannot continue says what is left', async () => {
  const fail = async (match: (method: string, path: string, nth: number) => boolean) => {
    const found = await tagged();
    let nth = 0;
    found.fake.force = (request) => {
      if (!isWrite(request)) return undefined;
      nth += 1;
      return match(request.method, request.path, nth) ? { status: 422 } : undefined;
    };
    const result = await apply(found.fake, UPDATE);
    return { ...found, result };
  };

  const open = await fail((_method, _path, nth) => nth === 1);
  assert.equal(open.result.outcomes[0]?.status, 'failed');
  assert.deepEqual(levelsOf(open.state.tags), [['v*', 40]]);

  const keep = await fail((_method, _path, nth) => nth === 2);
  assert.deepEqual(levelsOf(keep.state.tags), [['v*', 40]]);

  const locked = await fail((_method, _path, nth) => nth === 3);
  assert.match(locked.result.outcomes[0]!.reason!, /locked by the temporary rule "v\*\*"/);

  const left = await fail((_method, _path, nth) => nth === 4);
  assert.equal(left.result.outcomes[0]?.code, 'bridge.leftover');
  assert.match(left.result.outcomes[0]!.reason!, /"v\*\*" is still there/);
});

test('a leftover temporary rule goes only after the rule it stands for is back', async () => {
  const file = defaults('protected_tags: [{name: "v*", create: maintainers}]');
  const { fake, state } = await world();
  state.tags.push(rule('v**', 0));
  const planned = await plan(fake, file);
  assert.deepEqual(
    planned.result.changes.map(({ action, key }) => [action, key]),
    [
      ['create', 'protected_tags.v*'],
      ['delete', 'protected_tags.v**'],
    ],
  );
  fake.force = ({ method }) => (method === 'POST' ? { status: 422 } : undefined);
  const failed = await apply(fake, file);
  assert.deepEqual(endings(failed.outcomes), [
    'protected_tags.v* failed gitlab.invalid',
    'protected_tags.v** blocked blocked.prerequisite',
  ]);
  assert.deepEqual(levelsOf(state.tags), [['v**', 0]]);
  fake.force = () => undefined;
  await converges(fake, file);
  assert.deepEqual(levelsOf(state.tags), [['v*', 40]]);
});

test('a tag rule with more than one level is not replaced', async () => {
  const { fake, state } = await tagged();
  state.tags[0]!.create_access_levels.push({ access_level: 30, group_id: 4 });
  const { result } = await plan(fake, UPDATE);
  assert.equal(result.blocked[0]?.code, 'conflict.access-levels');
});
