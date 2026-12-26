import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apply, converges, endings, plan, writes } from './support/apply-world.js';
import type { FakeGitLab } from './support/fake-gitlab.js';
import { fakeGitLab, policy, run, runJson } from './support/harness.js';

/** A policy whose group `g` holds these keys. */
const groupPolicy = (group: unknown): string =>
  policy(JSON.stringify({ version: 1, groups: { g: group } }));

async function world(attributes: Record<string, unknown> = {}) {
  const fake = await fakeGitLab();
  fake.tokenFacts['scopes'] = ['api'];
  const group = fake.group('g', attributes);
  return { fake, group };
}

const DESTRUCTIVE = ['--yes', '--allow-destructive'];

const written = (fake: FakeGitLab): string[] =>
  writes(fake).map(({ method, path }) => `${method} ${path}`);

const SETTINGS = {
  description: 'Line one\nline "two" # three',
  visibility: 'private',
  request_access: false,
  project_creation: 'maintainer',
  subgroup_creation: 'owner',
  two_factor: { required: true, grace_period: 12 },
  lfs: false,
  emails: false,
  mentions: false,
  lock_sharing: true,
  prevent_outside_sharing: true,
  shared_runners: 'disabled_and_unoverridable',
  default_branch: 'trunk',
  default_branch_protection: {
    push: 'no one',
    merge: 'developers',
    allow_force_push: true,
    developers_can_initial_push: true,
  },
};

test('every key of a group is applied, and then nothing is left', async () => {
  const { fake, group } = await world();
  const subgroup = fake.group('g/s', { visibility: 'private' });
  const other = fake.group('g/s/other', { visibility: 'private' });
  const ana = fake.account('Ana');
  const file = groupPolicy({
    settings: SETTINGS,
    members: { ana: { level: 'developer', expires: '2999-01-01' } },
    shared_with: { 'g/s/other': 'reporter' },
    subgroups: { s: { settings: { description: 'below' }, members: { ana: 'maintainer' } } },
  });

  const applied = await converges(fake, file);
  assert.ok(applied.outcomes.every((outcome) => outcome.kind === 'group'));
  assert.equal(group['mentions_disabled'], true);
  assert.equal(group['require_two_factor_authentication'], true);
  assert.equal(subgroup['share_with_group_lock'], true);
  assert.equal(subgroup['description'], 'below');
  assert.deepEqual(fake.membersOf(group), ['Ana:30']);
  assert.deepEqual(fake.membersOf(subgroup), ['Ana:40']);
  assert.deepEqual(group['shared_with_groups'], [
    {
      group_id: other['id'],
      group_full_path: 'g/s/other',
      group_access_level: 20,
      expires_at: null,
    },
  ]);
  assert.equal(fake.members.get(group['id'])?.[0]?.id, ana.id);
});

test('a subgroup has no setting against sharing outside, and locks are noted', async () => {
  const { fake } = await world();
  fake.group('g/s');
  const file = groupPolicy({
    settings: { lock_sharing: true },
    subgroups: { s: { settings: { prevent_outside_sharing: true } } },
  });
  const { result } = await plan(fake, file);
  assert.equal(result.changes[0]?.note, 'GitLab sets it on the subgroups too.');
  assert.deepEqual(
    result.blocked.map(({ path, code }) => [path, code]),
    [['g/s', 'unavailable.setting']],
  );
});

test('the protection of new projects is sent whole, or not at all', async () => {
  const { fake, group } = await world();
  const file = groupPolicy({ settings: { default_branch_protection: { merge: 'developers' } } });
  await converges(fake, file);
  assert.deepEqual(writes(fake)[0]?.body, {
    default_branch_protection_defaults: {
      allowed_to_push: [{ access_level: 40 }],
      allowed_to_merge: [{ access_level: 30 }],
      allow_force_push: false,
      developer_can_initial_push: false,
    },
  });

  group['default_branch_protection_defaults'] = {
    allowed_to_push: [{ access_level: 40, user_id: 3 }],
    allowed_to_merge: [{ access_level: 40 }],
    allow_force_push: false,
    developer_can_initial_push: false,
  };
  const { result } = await plan(fake, file);
  assert.deepEqual(
    result.blocked.map(({ code }) => code),
    ['conflict.access-levels'],
  );
});

test('visibility narrows from the bottom and widens from the top', async () => {
  const { fake, group } = await world();
  const subgroup = fake.group('g/s');
  const project = fake.project('g/s/p', { visibility: 'public' });
  const at = (visibility: string): string =>
    groupPolicy({
      settings: { visibility },
      subgroups: { s: { settings: { visibility } } },
      defaults: { general: { visibility } },
    });
  const order = (): string[] => written(fake).map((line) => line.split(' ')[1] ?? '');

  await converges(fake, at('private'));
  const ids = [project, subgroup, group].map((entry) => String(entry['id']));
  assert.deepEqual(order(), [`/projects/${ids[0]}`, `/groups/${ids[1]}`, `/groups/${ids[2]}`]);

  fake.requests.length = 0;
  await converges(fake, at('public'));
  assert.deepEqual(order(), [`/groups/${ids[2]}`, `/groups/${ids[1]}`, `/projects/${ids[0]}`]);
});

test('what waits for the group above is blocked when that fails', async () => {
  const { fake, group } = await world({ visibility: 'private' });
  fake.group('g/s', { visibility: 'private' });
  fake.project('g/s/p', { visibility: 'private' });
  fake.force = ({ method, path }) =>
    method === 'PUT' && path === `/groups/${String(group['id'])}`
      ? { status: 400, body: { message: 'no' } }
      : undefined;
  const file = groupPolicy({
    settings: { visibility: 'public' },
    subgroups: { s: { settings: { visibility: 'public' } } },
    defaults: { general: { visibility: 'public' } },
  });
  const { code, outcomes } = await apply(fake, file);
  assert.equal(code, 5);
  assert.deepEqual(
    outcomes.map(({ path, status, code: why }) => [path, status, why]),
    [
      ['g', 'failed', 'gitlab.invalid'],
      ['g/s', 'blocked', 'blocked.prerequisite'],
      ['g/s/p', 'blocked', 'blocked.prerequisite'],
    ],
  );
});

test('exact members never remove the token, bots or the last owner', async () => {
  const { fake, group } = await world();
  const me = fake.account('me', { id: 7 });
  const bot = fake.account('group_1_bot_0123456789abcdef', { bot: true });
  const gone = fake.account('gone');
  fake.member(group, me, 50);
  fake.member(group, bot, 50);
  fake.member(group, gone, 30);
  const file = groupPolicy({ members: {}, members_mode: 'exact' });

  const { result } = await plan(fake, file);
  assert.equal(result.ignoredBots, 1);
  assert.deepEqual(
    result.changes.map(({ key, risk }) => [key, risk]),
    [['members.gone', 'destructive']],
  );
  assert.deepEqual(
    result.blocked.map(({ key, code }) => [key, code]),
    [['members.me', 'conflict.self']],
  );
});

test('two changes that would leave no human owner together are both blocked', async () => {
  const { fake, group } = await world();
  const [one, two] = [fake.account('one'), fake.account('two')];
  fake.member(group, one, 50);
  fake.member(group, two, 50);
  const file = groupPolicy({ members: { one: 'developer' }, members_mode: 'exact' });

  const { code, outcomes } = await apply(fake, file, DESTRUCTIVE);
  assert.equal(code, 4);
  assert.deepEqual(endings(outcomes), [
    'members.one blocked conflict.last-owner',
    'members.two blocked conflict.last-owner',
  ]);
  assert.deepEqual(fake.membersOf(group), ['one:50', 'two:50']);

  const kept = groupPolicy({ members: { one: 'owner' }, members_mode: 'exact' });
  await converges(fake, kept, DESTRUCTIVE);
  assert.deepEqual(fake.membersOf(group), ['one:50']);
});

test('an owner is added before the former one leaves', async () => {
  const { fake, group } = await world();
  fake.member(group, fake.account('old'), 50);
  fake.account('new');
  const file = groupPolicy({ members: { new: 'owner' }, members_mode: 'exact' });
  await converges(fake, file, DESTRUCTIVE);
  assert.deepEqual(fake.membersOf(group), ['new:50']);
});

test('a removal needs its flag and keeps the access below', async () => {
  const { fake, group } = await world();
  const subgroup = fake.group('g/s');
  const gone = fake.account('gone');
  fake.member(group, gone, 30);
  fake.member(subgroup, gone, 30);
  const file = groupPolicy({ members: {}, members_mode: 'exact' });

  const refused = await apply(fake, file);
  assert.notEqual(refused.code, 0);
  assert.deepEqual(writes(fake), []);

  const { result } = await plan(fake, file);
  assert.match(result.changes[0]?.note ?? '', /g\/s/);
  await converges(fake, file, DESTRUCTIVE);
  assert.equal(writes(fake)[0]?.query.get('skip_subresources'), 'true');
  assert.deepEqual(fake.membersOf(group), []);
  assert.deepEqual(fake.membersOf(subgroup), ['gone:30']);
});

test('a member who cannot be as asked holds back the removals', async () => {
  const { fake, group } = await world();
  const subgroup = fake.group('g/s');
  const boss = fake.account('boss');
  fake.member(group, boss, 40);
  fake.member(subgroup, fake.account('stays'), 30);
  const file = groupPolicy({
    subgroups: {
      s: { members: { boss: 'developer', nobody: 'guest' }, members_mode: 'exact' },
    },
  });
  const { code, outcomes } = await apply(fake, file, DESTRUCTIVE);
  assert.equal(code, 4);
  assert.deepEqual(endings(outcomes), [
    'members.boss blocked conflict.inherited',
    'members.nobody blocked unknown.user',
    'members.stays blocked blocked.prerequisite',
  ]);
  assert.deepEqual(fake.membersOf(subgroup), ['stays:30']);
});

test('an expiry is cleared when the file gives none', async () => {
  const { fake, group } = await world();
  fake.member(group, fake.account('ana'), 30, '2999-01-01');
  const file = groupPolicy({ members: { ana: 'developer' } });
  const { result } = await plan(fake, file);
  assert.equal(result.changes[0]?.risk, 'sensitive');
  await converges(fake, file);
  assert.deepEqual(writes(fake)[0]?.body, { access_level: 30, expires_at: null });
});

test('a date that has passed, and one that is none, are refused', async () => {
  const file = groupPolicy({
    members: {
      a: { level: 'guest', expires: '2000-01-01' },
      b: { level: 'guest', expires: '2999-02-30' },
    },
  });
  const { code, stderr } = await run(['config', 'validate', '--config', file]);
  assert.equal(code, 2);
  assert.match(stderr, /members\.a\.expires" must be today or later/);
  assert.match(stderr, /members\.b\.expires" must be a date written YYYY-MM-DD/);
});

test('a project takes members and shares from its layers', async () => {
  const { fake, group } = await world();
  fake.group('other');
  const project = fake.project('g/p');
  fake.account('ana');
  fake.account('bo');
  const file = groupPolicy({
    defaults: { members: { ana: 'developer' }, shared_with: { other: 'guest' } },
    projects: { p: { members: { bo: 'reporter' } } },
  });
  await converges(fake, file);
  assert.deepEqual(fake.membersOf(project), ['ana:30', 'bo:20']);
  assert.deepEqual(fake.membersOf(group), []);
  assert.equal((project['shared_with_groups'] as unknown[]).length, 1);
});

test('a share is made again to change it, and put back when that fails', async () => {
  const { fake, group } = await world();
  const other = fake.group('other');
  const held = {
    group_id: other['id'],
    group_full_path: 'other',
    group_access_level: 20,
    expires_at: null,
  };
  group['shared_with_groups'] = [held];
  const file = groupPolicy({ shared_with: { other: 'developer' } });

  let posts = 0;
  fake.force = ({ method, path }) =>
    method === 'POST' && path.endsWith('/share') && (posts += 1) === 1
      ? { status: 400, body: { message: 'no' } }
      : undefined;
  const failed = await apply(fake, file, DESTRUCTIVE);
  assert.equal(failed.code, 5);
  assert.deepEqual(group['shared_with_groups'], [held]);

  fake.force = () => undefined;
  await converges(fake, file, DESTRUCTIVE);
  assert.equal(
    (group['shared_with_groups'] as { group_access_level: number }[])[0]?.group_access_level,
    30,
  );
});

test('shares that GitLab would refuse or that cannot be seen are blocked', async () => {
  const { fake } = await world({ share_with_group_lock: true });
  fake.group('other');
  fake.project('g/p');
  const file = groupPolicy({
    shared_with: { nowhere: 'guest' },
    projects: { p: { shared_with: { g: 'guest', nowhere: 'guest', other: 'guest' } } },
  });
  const { result } = await plan(fake, file);
  assert.deepEqual(
    result.blocked.map(({ path, key, code }) => [path, key, code]),
    [
      ['g', 'shared_with.nowhere', 'unknown.group'],
      ['g/p', 'shared_with.g', 'conflict.own-group'],
      ['g/p', 'shared_with.nowhere', 'conflict.sharing-locked'],
      ['g/p', 'shared_with.other', 'conflict.sharing-locked'],
    ],
  );
});

test('a write is repeated after 429 only', async () => {
  const { fake, group } = await world();
  const file = groupPolicy({ settings: { lfs: false } });
  let puts = 0;
  fake.force = ({ method }) =>
    method === 'PUT' && (puts += 1) === 1
      ? { status: 429, headers: { 'retry-after': '0' } }
      : undefined;
  const applied = await apply(fake, file);
  assert.equal(applied.code, 0, applied.stdout);
  assert.equal(writes(fake).length, 2);
  assert.equal(group['lfs_enabled'], false);

  group['lfs_enabled'] = true;
  fake.requests.length = 0;
  fake.force = ({ method }) => (method === 'PUT' ? { status: 502 } : undefined);
  const failed = await apply(fake, file);
  assert.equal(failed.code, 5);
  assert.equal(writes(fake).length, 1);
});

test('an absent tag rule takes the temporary rules left for it', async () => {
  const { fake } = await world();
  const project = fake.project('g/p');
  fake
    .of(project)
    .tags.push(
      { name: 'v*', create_access_levels: [{ access_level: 40 }] },
      { name: 'v**', create_access_levels: [{ access_level: 0 }] },
    );
  const file = groupPolicy({ defaults: { protected_tags: [{ name: 'v*', state: 'absent' }] } });
  await converges(fake, file);
  assert.deepEqual(fake.of(project).tags, []);
});

test('--project and --type leave groups out', async () => {
  const { fake } = await world();
  fake.project('g/p');
  const file = groupPolicy({
    settings: { lfs: false },
    types: { t: {} },
    projects: { p: { type: 't' } },
  });
  for (const selector of [
    ['--project', 'p'],
    ['--type', 't'],
  ]) {
    const { code, document } = await runJson(['plan', '--config', file, ...selector], fake);
    assert.equal(code, 0, JSON.stringify(document));
  }
});

test('a declared subgroup that does not exist stops its group', async () => {
  const { fake } = await world();
  const file = groupPolicy({ subgroups: { nowhere: { settings: { lfs: false } } } });
  const { code, document } = await runJson(['plan', '--config', file], fake);
  assert.equal(code, 2);
  assert.equal(document.groups[0]?.error?.code, 'config.unknown-subgroup');
});

test('inspect config says what applies and where it is written', async () => {
  const file = policy(`version: 1
groups:
  Org/Team:
    settings:
      two_factor:
        required: true
    subgroups:
      sub:
        members:
          Ana: developer
        members_mode: exact
    defaults:
      merge:
        method: ff
    types:
      lib:
        protected_tags:
          - name: v*
            create: maintainers
    projects:
      sub/p:
        type: lib
        merge:
          squash: always
`);
  const project = await runJson([
    'inspect',
    'config',
    '--config',
    file,
    '--project',
    'org/team/sub/p',
  ]);
  assert.equal(project.code, 0, project.stdout);
  assert.deepEqual(
    project.document.policy?.entries.map(({ key, layer, at }) => `${key} ${layer} ${at}`),
    [
      `merge.method defaults ${file}:14`,
      `merge.squash projects.sub/p ${file}:24`,
      `protected_tags types.lib ${file}:18`,
    ],
  );
  assert.equal(project.document.policy?.type, 'lib');

  const subgroup = await run(['inspect', 'config', '--config', file, '--group', 'org/team/sub']);
  assert.match(subgroup.stdout, /members_mode: "exact" {2}\[subgroups\.sub, .*:11\]/);
  assert.match(subgroup.stdout, /members\.Ana: "developer" {2}\[subgroups\.sub, .*:10\]/);

  const group = await run(['inspect', 'config', '--config', file, '--group', 'org/team']);
  assert.match(group.stdout, /settings\.two_factor\.required: true {2}\[group, .*:6\]/);

  const outside = await run(['inspect', 'config', '--config', file, '--project', 'else/p']);
  assert.equal(outside.code, 2);
  const none = await run(['inspect', 'config', '--config', file]);
  assert.equal(none.code, 2);
});

test('layers remove members and shares by name, and a whole map with null', async () => {
  const file = groupPolicy({
    defaults: { members: { Ana: 'guest', bo: 'guest' }, shared_with: { other: 'guest' } },
    projects: { p: { members: { ana: null }, shared_with: null }, q: { members: { Bo: null } } },
    types: {},
  });
  const keys = async (project: string) => {
    const argv = ['inspect', 'config', '--config', file, '--project', `g/${project}`];
    return (await runJson(argv)).document.policy?.entries.map(({ key }) => key);
  };
  assert.deepEqual(await keys('p'), ['members.bo']);
  assert.deepEqual(await keys('q'), ['members.Ana', 'shared_with.other']);
  const elsewhere = await run(['inspect', 'config', '--config', file, '--group', 'else']);
  assert.equal(elsewhere.code, 2);
});

test('members and shares that are badly written are refused', async () => {
  const file = groupPolicy({
    members: {
      'a b': 'guest',
      one: 5,
      two: 'boss',
      three: { levle: 'guest' },
      Ana: 'guest',
      ana: 'guest',
    },
    shared_with: { 'x//y': 'guest', '/z': 'guest' },
  });
  const { code, stderr } = await run(['config', 'validate', '--config', file]);
  assert.equal(code, 2);
  for (const message of [
    /members\.a b" needs a username/,
    /members\.one" must be one of/,
    /members\.two" must be one of/,
    /unknown key "levle".*Did you mean "level"/,
    /declares both "Ana" and "ana"/,
    /shared_with\.x\/\/y" needs a path/,
    /shared_with\.\/z" needs a name without "\/"/,
  ]) {
    assert.match(stderr, message);
  }
});

test('a share that cannot be put back is said, and removals are destructive', async () => {
  const { fake, group } = await world();
  const [other, extra] = [fake.group('other'), fake.group('extra')];
  const held = (entry: Record<string, unknown>) => ({
    group_id: entry['id'],
    group_full_path: entry['full_path'],
    group_access_level: 20,
    expires_at: '2999-01-01',
  });
  group['shared_with_groups'] = [held(other), held(extra)];
  const file = groupPolicy({
    shared_with: { other: { level: 'reporter', expires: '2999-02-01' } },
    shared_with_mode: 'exact',
  });

  fake.force = ({ method, path }) =>
    method === 'POST' && path.endsWith('/share')
      ? { status: 400, body: { message: 'no' } }
      : undefined;
  const failed = await apply(fake, file, DESTRUCTIVE);
  assert.match(failed.outcomes[0]?.reason ?? '', /The group now has no access/);
  assert.equal(failed.outcomes[1]?.code, 'blocked.prerequisite');

  fake.force = () => undefined;
  const { result } = await plan(fake, file);
  assert.deepEqual(
    result.changes.map(({ key, action, risk }) => [key, action, risk]),
    [
      ['shared_with.other', 'create', 'sensitive'],
      ['shared_with.extra', 'delete', 'destructive'],
    ],
  );
  await converges(fake, file, DESTRUCTIVE);
});

test('a share or a member GitLab does not hold is not reported as applied', async () => {
  const { fake, group } = await world();
  fake.group('other');
  fake.member(group, fake.account('ana'), 30);
  fake.ignore = () => true;
  const file = groupPolicy({ members: { ana: 'owner' }, shared_with: { other: 'guest' } });
  const { code, outcomes } = await apply(fake, file);
  assert.equal(code, 5);
  assert.deepEqual(endings(outcomes), [
    'members.ana failed verify.mismatch',
    'shared_with.other failed verify.mismatch',
  ]);
});

test('levels above that the token cannot see are not judged, and projects keep access', async () => {
  const { fake, group } = await world();
  const subgroup = fake.group('g/s');
  const project = fake.project('g/s/p');
  const gone = fake.account('gone');
  fake.member(subgroup, gone, 30);
  fake.member(project, gone, 30);
  fake.force = ({ method, path }) =>
    method === 'GET' && path === '/groups/g/members' ? { status: 403 } : undefined;
  const file = groupPolicy({ subgroups: { s: { members: {}, members_mode: 'exact' } } });
  const { result } = await plan(fake, file);
  assert.match(result.changes[0]?.note ?? '', /g\/s\/p/);
  assert.deepEqual(fake.membersOf(group), []);
});

test('what a group does not say, or says in an unknown form, is not written', async () => {
  const { fake, group } = await world();
  delete group['lfs_enabled'];
  group['default_branch_protection_defaults'] = {};
  const file = groupPolicy({
    settings: { lfs: false, default_branch_protection: { push: 'developers' } },
  });
  const { result } = await plan(fake, file);
  assert.deepEqual(
    result.blocked.map(({ key, code }) => [key, code]),
    [
      ['settings.lfs', 'unavailable.setting'],
      ['settings.default_branch_protection.push', 'incomplete.rule'],
    ],
  );

  group['emails_enabled'] = 'maybe';
  const unreadable = await plan(fake, groupPolicy({ settings: { emails: false } }));
  assert.equal(unreadable.code, 4);
});

test('a group cannot be wider than the group it is in', async () => {
  const { fake } = await world({ visibility: 'private' });
  fake.group('g/s', { visibility: 'private' });
  const file = groupPolicy({ subgroups: { s: { settings: { visibility: 'public' } } } });
  const { result } = await plan(fake, file);
  assert.deepEqual(
    result.blocked.map(({ code }) => code),
    ['conflict.visibility'],
  );
});

test('changes that open a group are sensitive', async () => {
  const { fake } = await world({
    visibility: 'private',
    request_access_enabled: false,
    require_two_factor_authentication: true,
    project_creation_level: 'noone',
    subgroup_creation_level: 'owner',
    share_with_group_lock: true,
    prevent_sharing_groups_outside_hierarchy: true,
  });
  const file = groupPolicy({
    settings: {
      visibility: 'public',
      request_access: true,
      two_factor: { required: false, grace_period: 100 },
      project_creation: 'developer',
      subgroup_creation: 'maintainer',
      lock_sharing: false,
      prevent_outside_sharing: false,
      default_branch_protection: {
        push: 'developers',
        merge: 'developers',
        allow_force_push: true,
        developers_can_initial_push: true,
      },
    },
  });
  const { result } = await plan(fake, file);
  assert.equal(result.changes.length, 12);
  assert.ok(result.changes.every((change) => change.risk === 'sensitive'));
  const text = await run(['plan', '--config', file], fake);
  assert.match(text.stdout, /g \(group\)/);
});

test('a group that keeps sharing inside itself cannot invite one from outside', async () => {
  const { fake, group } = await world();
  fake.group('g/inner');
  const other = fake.group('other');
  group['prevent_sharing_groups_outside_hierarchy'] = true;
  group['shared_with_groups'] = [
    { group_id: other['id'], group_full_path: 'other', group_access_level: 20, expires_at: null },
  ];
  const file = groupPolicy({ shared_with: { other: 'developer', 'g/inner': 'guest' } });
  const { result } = await plan(fake, file);
  assert.deepEqual(
    result.blocked.map(({ key, code }) => [key, code]),
    [['shared_with.other', 'conflict.sharing-locked']],
  );
  assert.deepEqual(
    result.changes.map(({ key }) => key),
    ['shared_with.g/inner'],
  );
});
