import assert from 'node:assert/strict';
import {
  existsSync,
  lstatSync,
  readdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { parse } from 'yaml';
import { apply, converges, endings, plan, writes } from './support/apply-world.js';
import { TOKEN } from './support/fake-gitlab.js';
import type { FakeGitLab, Forced, Received } from './support/fake-gitlab.js';
import { label } from './support/fake-resources.js';
import { directory, fakeGitLab, policy, run, runJson } from './support/harness.js';

type Attributes = Record<string, unknown>;

const DESTRUCTIVE = ['--yes', '--allow-destructive'];

const groupPolicy = (group: unknown, path = 'g'): string =>
  policy(JSON.stringify({ version: 1, groups: { [path]: group } }));

async function world(attributes: Attributes = {}) {
  const fake = await fakeGitLab();
  fake.tokenFacts['scopes'] = ['api'];
  const group = fake.group('g', attributes);
  return { fake, group };
}

const shareOf = (group: Attributes, level = 20) => ({
  group_id: group['id'],
  group_full_path: group['full_path'],
  group_access_level: level,
  expires_at: null,
});

const written = (fake: FakeGitLab): string[] =>
  writes(fake).map(({ method, path }) => `${method} ${path}`);

/** A forced answer to the requests that match, and none to the others. */
const when =
  (method: string, path: RegExp, answer: Forced) =>
  (received: Received): Forced | undefined =>
    received.method === method && path.test(received.path) ? answer : undefined;

const HIDDEN: Forced = { status: 404, body: { message: '404 Group Not Found' } };

/** A group shared with another, and a policy that changes the level of the share. */
async function shared() {
  const { fake, group } = await world();
  const other = fake.group('other');
  fake.member(group, fake.account('me', { id: 7 }), 50);
  group['shared_with_groups'] = [shareOf(other)];
  const file = groupPolicy({ shared_with: { other: 'developer' } });
  return { fake, group, other, file };
}

test('a share is not removed when it may not be possible to make it again', async () => {
  const { fake } = await world();
  fake.group('top');
  const sub = fake.group('top/sub');
  const other = fake.group('other');
  fake.group('added');
  fake.member(sub, fake.account('me', { id: 7 }), 50);
  sub['shared_with_groups'] = [shareOf(other)];
  /** The top-level group is listed once, and hidden from then on. */
  fake.force = (received, count) =>
    received.path === '/groups/top' && count > 1 ? HIDDEN : undefined;
  const file = groupPolicy(
    { subgroups: { sub: { shared_with: { other: 'developer', added: 'guest' } } } },
    'top',
  );
  const { outcomes } = await apply(fake, file, DESTRUCTIVE);
  assert.deepEqual(endings(outcomes), [
    'shared_with.added applied',
    'shared_with.other blocked conflict.sharing-locked',
  ]);
  assert.deepEqual(written(fake), [`POST /groups/${String(sub['id'])}/share`]);
});

test('a share is not removed when the group it names is gone', async () => {
  const { fake, other, file } = await shared();
  fake.force = when('GET', new RegExp(`^/groups/${String(other['id'])}$`), HIDDEN);
  const { outcomes } = await apply(fake, file, DESTRUCTIVE);
  assert.deepEqual(endings(outcomes), ['shared_with.other blocked gitlab.not-found']);
  assert.deepEqual(writes(fake), []);
});

test('after a share that was made is not as asked, what is held is said', async () => {
  const { fake, group, other, file } = await shared();
  fake.lose = (received) => {
    if (received.method !== 'POST') return undefined;
    group['shared_with_groups'] = [shareOf(other, 40)];
    return undefined;
  };
  const otherwise = await apply(fake, file, DESTRUCTIVE);
  assert.equal(otherwise.code, 5);
  assert.match(otherwise.outcomes[0]?.reason ?? '', /holds another access: .*maintainer/);

  group['shared_with_groups'] = [shareOf(other)];
  let made = false;
  fake.lose = (received) => {
    if (received.method === 'POST') made = true;
    return undefined;
  };
  fake.force = ({ method, path }) =>
    made && method === 'GET' && /^\/groups\/\d+$/.test(path) ? { status: 403 } : undefined;
  const unread = await apply(fake, file, DESTRUCTIVE);
  assert.equal(unread.outcomes[0]?.status, 'failed');
  assert.match(unread.outcomes[0]?.reason ?? '', /could not be read; check it/);
});

test('a removal that times out and cannot be read back is not followed by anything', async () => {
  const { fake, file } = await shared();
  let tried = false;
  fake.force = ({ method, path }) => {
    if (method === 'DELETE') {
      tried = true;
      return { status: 504 };
    }
    return tried && /^\/groups\/\d+$/.test(path) ? { status: 403 } : undefined;
  };
  const { outcomes } = await apply(fake, file, DESTRUCTIVE);
  assert.equal(outcomes[0]?.status, 'failed');
  assert.match(outcomes[0]?.reason ?? '', /could not be read; check it/);
  assert.equal(writes(fake).length, 1);
});

test('changing a share needs more than --yes', async () => {
  const { fake, file } = await shared();
  const { result } = await plan(fake, file);
  assert.equal(result.changes[0]?.risk, 'destructive');
  const refused = await apply(fake, file);
  assert.equal(refused.code, 4);
  assert.deepEqual(writes(fake), []);
});

test('a share that may give the token its access is left alone', async () => {
  const { fake, group } = await world();
  const [mine, theirs] = [fake.group('mine'), fake.group('theirs')];
  const me = fake.account('me', { id: 7 });
  fake.member(mine, me, 30);
  group['shared_with_groups'] = [shareOf(mine, 50), shareOf(theirs, 50)];
  const file = groupPolicy({ shared_with: {}, shared_with_mode: 'exact' });
  const { code, outcomes } = await apply(fake, file, DESTRUCTIVE);
  assert.equal(code, 4);
  assert.deepEqual(endings(outcomes), [
    'shared_with.mine blocked conflict.self',
    'shared_with.theirs applied',
  ]);
  assert.deepEqual(written(fake), [
    `DELETE /groups/${String(group['id'])}/share/${String(theirs['id'])}`,
  ]);
  group['shared_with_groups'] = [shareOf(mine, 50), shareOf(theirs, 50)];

  const change = groupPolicy({ shared_with: { mine: 'guest' } });
  const { result } = await plan(fake, change);
  assert.match(result.blocked[0]?.reason ?? '', /may get its access here.*role owner/);

  fake.force = when('GET', /members\/all\//, { status: 403 });
  const unknown = await plan(fake, file);
  assert.deepEqual(
    unknown.result.blocked.map(({ code: why }) => why),
    ['conflict.self', 'conflict.self'],
  );

  fake.force = () => undefined;
  fake.member(group, me, 50);
  await converges(fake, file, DESTRUCTIVE);
});

test('a path made of digits is not taken for the group with that id', async () => {
  const { fake, group } = await world();
  const id = String(group['id']);
  const declared = await runJson(['plan', '--config', groupPolicy({}, id)], fake);
  assert.equal(declared.code, 3);
  assert.match(declared.document.groups[0]?.error?.message ?? '', /GitLab answered with "g"/);

  fake.group('other');
  const file = groupPolicy({ shared_with: { [id]: 'guest' } }, 'other');
  const { result } = await plan(fake, file);
  assert.equal(result.blocked[0]?.code, 'unknown.group');
  assert.match(result.blocked[0]?.reason ?? '', /GitLab answered with "g"/);

  const subgroup = await runJson(
    ['plan', '--config', groupPolicy({ subgroups: { nowhere: {} } })],
    fake,
  );
  assert.equal(subgroup.document.groups[0]?.error?.code, 'config.unknown-subgroup');
  const init = await run(['init', '--group', id], fake);
  assert.equal(init.code, 3);
});

test('a saved plan is refused when a name now belongs to another id', async () => {
  const { fake } = await world();
  const other = fake.group('other');
  const project = fake.project('g/p');
  const ana = fake.account('ana');
  fake.of(project).labels.push(label('bug'));
  const file = groupPolicy({
    members: { ana: 'developer' },
    shared_with: { other: 'guest' },
    defaults: { labels: [{ name: 'bug', color: 'red' }] },
  });
  const out = join(directory(), 'plan.json');
  const saved = await run(['plan', '--config', file, '--out', out], fake);
  assert.equal(saved.code, 1, saved.stderr);
  assert.match(readFileSync(out, 'utf8'), /"subjectId"/);
  const stale = async () => {
    const applied = await runJson(['apply', '--config', file, '--plan', out, '--yes'], fake);
    assert.equal(applied.document.error?.code, 'plan.stale');
    assert.deepEqual(writes(fake), []);
  };

  const held = fake.of(project).labels[0]!;
  held.id += 1000;
  await stale();
  held.id -= 1000;
  ana.id += 1000;
  await stale();
  ana.id -= 1000;
  other['id'] = 9999;
  await stale();
});

test('only active people count as owners, and not for less time', async () => {
  const { fake, group } = await world();
  const [one, two, gone] = [
    fake.account('one'),
    fake.account('two'),
    fake.account('gone', { state: 'blocked' }),
  ];
  const owners = (): void => {
    fake.members.set(group['id'], []);
    fake.member(group, one, 50);
    fake.member(group, gone, 50);
  };
  const blocked = async (members: unknown, mode = 'additive') => {
    const file = groupPolicy({ members, members_mode: mode });
    const { result } = await plan(fake, file);
    return result.blocked.map(({ key, code }) => `${key} ${code}`);
  };

  owners();
  assert.deepEqual(await blocked({ gone: 'owner' }, 'exact'), ['members.one conflict.last-owner']);
  assert.deepEqual(await blocked({ one: { level: 'owner', expires: '2999-01-01' } }), [
    'members.one conflict.last-owner',
  ]);
  assert.deepEqual(await blocked({ one: 'developer', gone: 'owner' }), [
    'members.one conflict.last-owner',
  ]);

  owners();
  fake.member(group, two, 50, '2999-06-01');
  const later = { one: { level: 'owner', expires: '2999-01-01' } };
  assert.deepEqual(await blocked(later), ['members.one conflict.last-owner']);
  assert.deepEqual(await blocked({ two: { level: 'owner', expires: '2999-01-01' } }), []);

  fake.members.set(group['id'], []);
  fake.member(group, one, 50, '2999-01-01');
  assert.deepEqual(await blocked({ one: { level: 'owner', expires: '2998-01-01' } }), [
    'members.one conflict.last-owner',
  ]);

  const file = groupPolicy({ members: { gone: 'developer' } });
  const { result } = await plan(fake, file);
  assert.match(result.changes[0]?.note ?? '', /not active/);
  const today = new Date().toISOString().slice(0, 10);
  const now = await run([
    'config',
    'validate',
    '--config',
    groupPolicy({ members: { one: { level: 'guest', expires: today } } }),
  ]);
  assert.equal(now.code, 0, now.stderr);
});

test('a person is not taken for a bot by the name, nor anyone unknown removed', async () => {
  const { fake, group } = await world();
  const person = fake.account('project_1_bot');
  const odd = fake.account('group_2_bot');
  fake.member(group, person, 30);
  const file = groupPolicy({ members: {}, members_mode: 'exact' });
  const read = await plan(fake, file);
  assert.deepEqual(
    read.result.changes.map(({ key }) => key),
    ['members.project_1_bot'],
  );
  assert.equal(read.result.ignoredBots, 0);

  fake.member(group, odd, 30);
  fake.force = when('GET', /^\/users\/\d+$/, { status: 403 });
  const { result } = await plan(fake, file);
  assert.deepEqual(result.changes, []);
  assert.deepEqual(
    result.blocked.map(({ key, code }) => `${key} ${code}`),
    ['members.project_1_bot unknown.user', 'members.group_2_bot unknown.user'],
  );
  const declared = await plan(fake, groupPolicy({ members: { group_2_bot: 'developer' } }));
  assert.deepEqual(declared.result.changes, []);
});

test('a group widens only when everything else of it was applied', async () => {
  const { fake, group } = await world({ visibility: 'private' });
  fake.group('g/s', { visibility: 'private' });
  const file = groupPolicy({
    settings: { visibility: 'public', lfs: false },
    subgroups: { s: { settings: { visibility: 'public' } } },
  });
  fake.force = ({ method, body }) =>
    method === 'PUT' && (body as Attributes)['lfs_enabled'] !== undefined
      ? { status: 400, body: { message: 'no' } }
      : undefined;
  const failed = await apply(fake, file);
  assert.deepEqual(endings(failed.outcomes), [
    'settings.lfs failed gitlab.invalid',
    'settings.visibility blocked blocked.prerequisite',
    'settings.visibility blocked blocked.prerequisite',
  ]);
  assert.equal(group['visibility'], 'private');

  fake.force = () => undefined;
  delete group['emails_enabled'];
  const unavailable = await apply(
    fake,
    groupPolicy({ settings: { visibility: 'public', emails: false } }),
  );
  assert.deepEqual(endings(unavailable.outcomes), [
    'settings.emails blocked unavailable.setting',
    'settings.visibility blocked blocked.prerequisite',
  ]);
  assert.equal(group['visibility'], 'private');
});

test('a project moved between the plan and the write is not written', async () => {
  const { fake } = await world();
  const project = fake.project('g/p', { visibility: 'private' });
  const file = groupPolicy({ defaults: { merge: { method: 'ff' } } });
  const answered = await runJson(['apply', '--config', file], fake, {
    ask: async () => {
      project['path_with_namespace'] = 'elsewhere/p';
      return 'y';
    },
  });
  assert.match(answered.stdout, /conflict\.changed/);
  assert.deepEqual(writes(fake), []);
});

test('writes of members and shares that keep being limited are given up and said', async () => {
  const { fake, group } = await world();
  fake.group('other');
  fake.account('new');
  fake.member(group, fake.account('old'), 30);
  const limited: Forced = { status: 429, headers: { 'retry-after': '0' } };
  const file = groupPolicy({
    members: { new: 'developer' },
    members_mode: 'exact',
    shared_with: { other: 'guest' },
  });
  fake.force = when('POST', /./, limited);
  const posts = await apply(fake, file, DESTRUCTIVE);
  assert.equal(posts.code, 5);
  assert.deepEqual(endings(posts.outcomes), [
    'members.new failed gitlab.rate-limit',
    'members.old blocked blocked.prerequisite',
    'shared_with.other failed gitlab.rate-limit',
  ]);
  assert.equal(writes(fake).length, 8);

  fake.force = () => undefined;
  await converges(fake, file, DESTRUCTIVE);

  fake.member(group, fake.account('extra'), 30);
  const removal = groupPolicy({
    members: { new: 'developer' },
    members_mode: 'exact',
    shared_with: { other: 'developer' },
  });
  fake.requests.length = 0;
  fake.force = when('DELETE', /./, limited);
  const deletes = await apply(fake, removal, DESTRUCTIVE);
  assert.deepEqual(endings(deletes.outcomes), [
    'members.extra failed gitlab.rate-limit',
    'shared_with.other failed gitlab.rate-limit',
  ]);
  assert.match(deletes.outcomes[1]?.reason ?? '', /holds what there was before/);
  assert.equal(writes(fake).length, 8);

  fake.requests.length = 0;
  fake.force = when('POST', /share$/, limited);
  const lost = await apply(fake, removal, DESTRUCTIVE);
  assert.match(lost.outcomes[1]?.reason ?? '', /now has no access/);
  const shares = writes(fake).filter(({ path }) => path.includes('share'));
  assert.equal(shares.length, 9);
});

test('init writes no secret, not even in the name of something', async () => {
  const fake = await fakeGitLab();
  const secret = ['glpat', 'abcdefgh12345678'].join('-');
  const session = `_gitlab_session=${'a'.repeat(20)}`;
  fake.group('g', { description: `the token is ${TOKEN}`, default_branch: 'main\u202e' });
  fake.group(`g/${secret}`);
  const project = fake.project('g/p', {
    topics: ['ok', 'https://user@example.org'],
    description: 'see https://example.org/?job_token=abc',
    ci_config_path: session,
  });
  fake.project(`g/${secret}-project`);
  const state = fake.of(project);
  state.keys.push({ id: 1, title: `key ${secret}`, can_push: true });
  state.branches.push(
    {
      rule: 1,
      name: 'main',
      push_access_levels: [{ access_level: 40, deploy_key_id: 1 }],
      merge_access_levels: [{ access_level: 40 }],
      allow_force_push: false,
    },
    {
      rule: 2,
      name: secret,
      push_access_levels: [{ access_level: 40 }],
      merge_access_levels: [{ access_level: 40 }],
      allow_force_push: false,
    },
  );
  state.tags.push({ name: secret, create_access_levels: [{ access_level: 40 }] });
  state.labels.push(label(secret), label('safe\u202e\u2028\u007f', '#000000', 'ftp://:pw@host'));
  state.labels.push(label('unseen\u202e', '#000000', 'two\nlines\u{e0041}'));

  const { code, stdout, stderr } = await run(['init', '--group', 'g'], fake);
  assert.equal(code, 0, stderr);
  const output = stdout + stderr;
  for (const value of [secret, TOKEN, 'abc', 'user@', ':pw@', session]) {
    assert.ok(!output.includes(value), value);
  }
  assert.doesNotMatch(stdout, /[\u007f\u2028\u202e\u{e0041}]/u);
  assert.match(stdout, /\\u202e/);
  for (const what of [
    /a label whose name looks like a secret/,
    /a protected tag whose name looks like a secret/,
    /a protected branch whose name looks like a secret/,
    /"main": a deploy key title looks like a secret/,
    /general\.topics: it looks like it holds a secret/,
    /a project whose path looks like a secret, so there are no "defaults"/,
    /a subgroup whose path looks like a secret/,
  ]) {
    assert.match(stderr, what);
  }
  const document = parse(stdout) as {
    groups: { g: { default_branch?: string; projects: { p: { labels: { name: string }[] } } } };
  };
  assert.deepEqual(
    document.groups.g.projects.p.labels.map(({ name }) => name),
    ['unseen\u202e'],
  );
});

test('init --out does not write through a link', async (context) => {
  const { fake } = await world();
  const root = directory();
  const target = join(root, 'target.yml');
  const link = join(root, 'link.yml');
  const dangling = join(root, 'dangling.yml');
  writeFileSync(target, 'kept');
  try {
    /** On Windows a junction can be made without privileges; elsewhere the type is ignored. */
    symlinkSync(target, link, 'junction');
    symlinkSync(join(root, 'missing.yml'), dangling, 'junction');
  } catch {
    context.skip('this platform does not let the test create links');
    return;
  }
  for (const out of [link, dangling]) {
    const { code, stderr } = await run(['init', '--group', 'g', '--out', out], fake);
    assert.equal(code, 2);
    assert.match(stderr, /already exists/);
    assert.ok(lstatSync(out).isSymbolicLink());
  }
  assert.equal(readFileSync(target, 'utf8'), 'kept');
  assert.ok(!existsSync(join(root, 'missing.yml')));
  const present = ['dangling.yml', 'link.yml', 'target.yml'];
  assert.deepEqual(readdirSync(root).sort(), present);

  const { code, stderr } = await run(
    ['init', '--group', 'g', '--out', join(root, 'new.yml')],
    fake,
  );
  assert.equal(code, 0, stderr);
  assert.deepEqual(readdirSync(root).sort(), [...present, 'new.yml'].sort());
});
