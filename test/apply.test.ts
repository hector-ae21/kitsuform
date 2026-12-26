import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  apply,
  converges,
  defaults,
  endings,
  isWrite,
  plan,
  world,
  writes,
} from './support/apply-world.js';
import { branch, label } from './support/fake-resources.js';
import { run } from './support/harness.js';

const EVERYTHING = `general: {visibility: internal, description: A service, topics: [a], default_branch: stable}
merge: {method: ff, pipelines_must_succeed: true, skipped_pipelines_succeed: true}
protected_branches:
  - {name: main, push: no one, merge: maintainers, deploy_keys: [release]}
  - {name: release/*, push: maintainers, merge: developers, allow_force_push: true}
protected_tags:
  - {name: "v*", create: maintainers}
labels:
  - {name: bug, color: red, description: Broken}
  - {name: feature, color: "#0f0", renamed_from: enhancement}`;

async function everything() {
  const found = await world();
  const { fake, state } = found;
  fake.groups[0]!['visibility'] = 'public';
  state.refs.push('stable');
  state.keys.push({ id: 5, title: 'release', can_push: true });
  state.branches.push(branch('main', 40, 40, true));
  state.labels.push(label('enhancement', '#000000'));
  return found;
}

test('a first apply makes every change, and the second plan is empty', async () => {
  const { fake, project, state } = await everything();
  const file = defaults(EVERYTHING);
  const applied = await converges(fake, file);
  assert.ok(applied.outcomes.every((outcome) => outcome.status === 'applied'));
  assert.equal(applied.outcomes.length, 12);
  assert.equal(project['default_branch'], 'stable');
  assert.equal(state.branches[0]?.allow_force_push, true);
  assert.deepEqual(
    state.branches[0]?.push_access_levels.map((entry) => entry.deploy_key_id),
    [undefined, 5],
  );
  assert.deepEqual(state.labels.map((entry) => [entry.name, entry.color]).sort(), [
    ['bug', '#ff0000'],
    ['feature', '#00ff00'],
  ]);
  const sent = writes(fake);
  const visibility = sent.filter((entry) => 'visibility' in ((entry.body ?? {}) as object));
  assert.equal(visibility[0], sent.at(-1), 'widening the visibility comes last');
});

test('plan and audit send only GET, even with branch rules to change', async () => {
  const { fake } = await everything();
  const file = defaults(EVERYTHING);
  await run(['plan', '--config', file], fake);
  await run(['audit', '--config', file], fake);
  assert.deepEqual([...new Set(fake.requests.map((entry) => entry.method))], ['GET']);
  await apply(fake, file);
  const posted = fake.requests.filter((entry) => entry.operation !== undefined);
  assert.deepEqual(
    posted.map((entry) => entry.operation),
    ['query', 'mutation'],
  );
});

const FAMILIES: Readonly<Record<string, string>> = {
  settings: 'merge: {method: ff}',
  'branch creation': 'protected_branches: [{name: x, push: developers, merge: developers}]',
  'branch update': 'protected_branches: [{name: main, push: developers}]',
  'branch removal': 'protected_branches: [{name: main, state: absent}]',
  'tag creation': 'protected_tags: [{name: "r*", create: maintainers}]',
  'tag update': 'protected_tags: [{name: "v*", create: developers}]',
  'tag removal': 'protected_tags: [{name: "v*", state: absent}]',
  'label creation': 'labels: [{name: new, color: red}]',
  'label update': 'labels: [{name: old, color: red}]',
  'label removal': 'labels: [{name: old, state: absent}]',
};

async function seeded() {
  const found = await world();
  found.state.branches.push(branch('main', 40, 40));
  found.state.tags.push({ name: 'v*', create_access_levels: [{ access_level: 40 }] });
  found.state.labels.push(label('old'));
  return found;
}

test('a success GitLab did not carry out is a failure, for every kind of write', async () => {
  for (const [kind, lines] of Object.entries(FAMILIES)) {
    const { fake } = await seeded();
    fake.ignore = () => true;
    const result = await apply(fake, defaults(lines), ['--yes', '--allow-destructive']);
    assert.equal(result.code, 5, kind);
    assert.deepEqual(
      result.outcomes.map(({ status, code }) => [status, code]),
      [['failed', 'verify.mismatch']],
      kind,
    );
  }
});

test('an unknown answer is settled by reading again, and never sent twice', async () => {
  for (const [kind, lines] of Object.entries(FAMILIES)) {
    const options = ['--yes', '--allow-destructive'];
    const done = await seeded();
    done.fake.lose = (request) => (isWrite(request) ? { status: 500 } : undefined);
    const kept = await apply(done.fake, defaults(lines), options);
    assert.equal(kept.code, 0, `${kind}: ${kept.stdout}`);

    const lost = await seeded();
    lost.fake.force = (request) => (isWrite(request) ? { status: 500 } : undefined);
    const failed = await apply(lost.fake, defaults(lines), options);
    assert.equal(failed.code, 5, kind);
    assert.equal(failed.outcomes[0]?.status, 'failed', kind);
    assert.equal(writes(lost.fake).length, 1, kind);
  }
});

test('a refused request fails every setting in it with the same message', async () => {
  const { fake } = await world();
  fake.force = ({ method }) =>
    method === 'PUT' ? { status: 400, body: { message: 'no' } } : undefined;
  const result = await apply(fake, defaults('merge: {method: ff, pipelines_must_succeed: true}'));
  assert.equal(result.code, 5);
  assert.equal(new Set(result.outcomes.map((outcome) => outcome.reason)).size, 1);
  assert.equal(writes(fake).length, 1);

  fake.force = ({ method }) => (method === 'PUT' ? { status: 403 } : undefined);
  assert.equal((await apply(fake, defaults('merge: {method: ff}'))).code, 3);
});

test('a wider visibility waits for everything else in the project', async () => {
  const { fake, project } = await world();
  fake.groups[0]!['visibility'] = 'public';
  const file = defaults(`general: {visibility: public}
protected_branches: [{name: main, push: maintainers}]`);
  const result = await apply(fake, file);
  assert.equal(result.code, 4);
  assert.deepEqual(endings(result.outcomes), [
    'general.visibility blocked blocked.prerequisite',
    'protected_branches.main blocked incomplete.rule',
  ]);
  assert.equal(project['visibility'], 'private');
  assert.equal(writes(fake).length, 0);
});

test('a branch rule that cannot be rewritten safely is left alone', async () => {
  const { fake, state } = await world();
  const users = branch('users', 40, 40);
  users.push_access_levels.push({ access_level: 40, user_id: 9 });
  const inherited = { ...branch('group', 40, 40), inherited: true };
  state.branches.push(users, inherited, branch('keys', 40, 40));
  state.keys.push({ id: 1, title: 'ro', can_push: false });
  const file = defaults(`protected_branches:
  - {name: users, push: developers}
  - {name: group, push: developers}
  - {name: keys, deploy_keys: [ro]}
  - {name: other, push: developers, merge: developers, deploy_keys: [none]}
  - {name: gone, state: absent}`);
  const { code, result } = await plan(fake, file);
  assert.equal(code, 4);
  assert.equal(result.changes.length, 0);
  assert.deepEqual(result.blocked.map((entry) => entry.code).sort(), [
    'conflict.access-levels',
    'conflict.inherited',
    'unknown.deploy-key',
    'unknown.deploy-key',
  ]);
});

test('branch rules change in place, keeping deploy keys and force push', async () => {
  const { fake, state } = await world();
  const main = branch('main', 40, 40, true);
  main.push_access_levels.push({ access_level: 40, deploy_key_id: 3 });
  state.branches.push(main);
  state.keys.push({ id: 3, title: 'deploy', can_push: true });
  const file = defaults('protected_branches: [{name: main, merge: developers}]');
  const planned = await plan(fake, file);
  assert.equal(planned.result.changes[0]?.risk, 'sensitive');
  await converges(fake, file);
  assert.equal(main.allow_force_push, true);
  assert.deepEqual(main.push_access_levels, [
    { access_level: 40 },
    { access_level: 40, deploy_key_id: 3 },
  ]);
  assert.ok(!fake.requests.some((entry) => entry.method === 'DELETE'));
});

test('without GraphQL a change is blocked, and a refused mutation fails', async () => {
  const file = defaults('protected_branches: [{name: main, push: developers}]');
  const { fake } = await seeded();
  fake.force = ({ path }) => (path === '/api/graphql' ? { status: 404 } : undefined);
  const blocked = await apply(fake, file);
  assert.deepEqual(endings(blocked.outcomes), [
    'protected_branches.main blocked unavailable.graphql',
  ]);

  for (const body of [
    { errors: [{ message: 'nope' }] },
    { data: { project: { branchRules: { nodes: [], pageInfo: {} } } } },
  ]) {
    fake.force = ({ path }) => (path === '/api/graphql' ? { status: 200, body } : undefined);
    const result = await apply(fake, file);
    assert.equal(result.outcomes[0]?.status === 'applied', false);
  }
  fake.force = ({ operation }) =>
    operation === 'mutation'
      ? { status: 200, body: { data: { branchRuleUpdate: { errors: ['not allowed'] } } } }
      : undefined;
  const refused = await apply(fake, file);
  assert.deepEqual(endings(refused.outcomes), ['protected_branches.main failed gitlab.invalid']);
  assert.match(refused.outcomes[0]!.reason!, /not allowed/);
});

test('inherited labels are left to their group', async () => {
  const { fake } = await world();
  fake.groupLabels.set('g', [label('shared')]);
  for (const entry of [
    '{name: shared, color: red}',
    '{name: theirs, color: red, renamed_from: shared}',
    '{name: shared, state: absent}',
  ]) {
    const { result } = await plan(fake, defaults(`labels: [${entry}]`));
    assert.equal(result.changes.length, 0, entry);
    assert.equal(result.blocked[0]?.code, 'conflict.inherited', entry);
    assert.match(result.blocked[0]!.reason, /group "g"/);
  }
});

test('a destructive change needs more than --yes', async () => {
  const file = defaults(`merge: {method: ff}
labels: [{name: old, state: absent}]`);
  const refused = await seeded();
  const result = await apply(refused.fake, file);
  assert.equal(result.code, 4);
  assert.deepEqual(endings(result.outcomes), [
    'labels.old blocked destructive.not-allowed',
    'merge.method blocked destructive.not-allowed',
  ]);
  assert.equal(writes(refused.fake).length, 0);

  await converges((await seeded()).fake, file, ['--yes', '--allow-destructive']);

  for (const [replies, code] of [
    [['y', 'g'], 0],
    [['y', 'no'], 4],
  ] as const) {
    const asked: string[] = [];
    const queue = [...replies];
    const found = await seeded();
    const answered = await apply(found.fake, file, [], {
      ask: async (question) => {
        asked.push(question);
        return queue.shift() ?? '';
      },
    });
    assert.equal(answered.code, code, answered.stderr);
    assert.match(asked[1]!, /Type its path to confirm/);
    assert.match(answered.stderr, /\[destructive\]/);
  }
});

test('without a yes nothing is written', async () => {
  const file = defaults('merge: {method: ff}');
  const answers = [undefined, async () => '', async () => 'n', async () => Promise.reject()];
  for (const ask of answers) {
    const { fake } = await world();
    const result = await apply(fake, file, [], ask ? { ask } : {});
    assert.equal(result.code, 1);
    assert.deepEqual(endings(result.outcomes), ['merge.method blocked blocked.declined']);
    assert.equal(writes(fake).length, 0);
  }
  const { fake } = await world();
  const yes = await apply(fake, file, [], { ask: async () => 'YES' });
  assert.equal(yes.code, 0);
});

test('nothing to change asks nothing, and text reports each outcome', async () => {
  const { fake } = await world({ merge_method: 'ff' });
  const same = await apply(fake, defaults('merge: {method: ff}'), []);
  assert.equal(same.code, 0);
  assert.equal(same.outcomes.length, 0);

  const text = await run(['apply', '--config', defaults('merge: {method: merge}'), '--yes'], fake);
  assert.equal(text.code, 0);
  assert.match(text.stdout, /merge\.method/);
  assert.match(text.stdout, /applied/);
});

test('what is shown before asking is escaped', async () => {
  const { fake } = await world({ description: 'x\u001b[2J\u202e' });
  const asked: string[] = [];
  const result = await run(['apply', '--config', defaults('general: {description: y}')], fake, {
    ask: async (question) => {
      asked.push(question);
      return 'n';
    },
  });
  assert.doesNotMatch(result.stdout + result.stderr + asked.join(''), /[\u001b\u202e]/);
});

test('a read_api token is refused before the first write', async () => {
  const { fake } = await world();
  fake.tokenFacts['scopes'] = ['read_api'];
  const result = await apply(fake, defaults('merge: {method: ff}'));
  assert.equal(result.code, 3);
  assert.equal(result.document.error?.code, 'auth.scope');
  assert.match(result.document.error!.message, /"api"/);
  assert.equal(writes(fake).length, 0);
});
