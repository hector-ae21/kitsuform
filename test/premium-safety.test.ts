import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import type { PlanResult, SavedPlan } from '../src/types/index.js';
import { apply, defaults, endings, plan, world, writes } from './support/apply-world.js';
import type { FakeGitLab } from './support/fake-gitlab.js';
import type { FakeRule } from './support/fake-premium.js';
import { branch } from './support/fake-resources.js';
import type { Access } from './support/fake-resources.js';
import { directory, run, runJson } from './support/harness.js';
import { paidWorld } from './support/premium-world.js';

const risks = (result: PlanResult): string[] =>
  result.changes.map(({ key, action, risk }) => `${key} ${action} ${risk}`).sort();

const codes = (result: PlanResult): string[] =>
  result.blocked.map(({ key, code }) => `${key} ${code}`).sort();

const planned = async (fake: FakeGitLab, lines: string) =>
  (await plan(fake, defaults(lines))).result;

const rule = (id: number, name: string, extra: Partial<FakeRule> = {}): FakeRule => ({
  id,
  name,
  rule_type: 'regular',
  approvals_required: 1,
  users: [],
  groups: [],
  applies_to_all_protected_branches: false,
  protected_branches: [],
  contains_hidden_groups: false,
  ...extra,
});

test('the rule of any user never takes over a regular rule of the same name', async () => {
  const { fake, held } = await paidWorld();
  held.rules.push(rule(1, 'Anyone'));
  const lines = 'approval_rules:\n  - { name: Anyone, any: true, required: 1 }';
  assert.deepEqual(codes(await planned(fake, lines)), ['approval_rules.Anyone conflict.rule-type']);

  held.rules.push(rule(2, 'All Members', { rule_type: 'any_approver' }));
  assert.deepEqual(codes(await planned(fake, lines)), ['approval_rules.Anyone conflict.rule-type']);
});

test('a rule GitLab created with another type is not taken for the one asked', async () => {
  const { fake, held } = await paidWorld();
  fake.lose = ({ method, path }) => {
    if (method === 'POST' && path.endsWith('/approval_rules')) {
      for (const entry of held.rules) entry.rule_type = 'regular';
    }
    return undefined;
  };
  const done = await apply(
    fake,
    defaults('approval_rules:\n  - { name: Anyone, any: true, required: 1 }'),
  );
  assert.deepEqual(endings(done.outcomes), ['approval_rules.Anyone failed verify.mismatch']);
});

test('null reads through the meaning a setting has where it is inverted', async () => {
  const { fake, held } = await paidWorld();
  held.approvals['merge_requests_disable_committers_approval'] = null;
  const allowed = await planned(fake, 'approvals: { committer_approval: true }');
  assert.deepEqual(allowed.changes, []);
  const denied = await planned(fake, 'approvals: { committer_approval: false }');
  assert.deepEqual(
    denied.changes.map(({ from, to }) => [from, to]),
    [[true, false]],
  );
});

test('approval settings that GitLab does not return are unreadable, not unset', async () => {
  const { fake } = await paidWorld();
  fake.lose = ({ method, path }) =>
    method === 'GET' && path.endsWith('/approvals') ? { status: 200, body: 'null' } : undefined;
  const file = defaults('approvals: { author_approval: false }');
  const done = await run(['plan', '--config', file], fake);
  assert.equal(done.code, 4, done.stdout);
  assert.match(done.stdout, /returned no merge request approval settings/);
  const written = await run(['init', '--group', 'g'], fake);
  assert.equal(written.code, 0, written.stderr);
  assert.match(written.stderr, /approval settings: GitLab returned none/);
  assert.doesNotMatch(written.stdout, /author_approval/);
});

/** Give a username to a new account, so that the same name is another user. */
function replace(fake: FakeGitLab, project: Record<string, unknown>, name: string): void {
  const old = fake.accounts.find((account) => account.username === name)!;
  old.username = `${name}-before`;
  fake.member(project, fake.account(name), 40);
}

const NAMES_ANA = [
  'protected_branches:\n  - { name: main, push: [{ user: ana }], merge: maintainers }',
  'protected_tags:\n  - { name: "v*", create: [{ user: ana }] }',
  'approval_rules:\n  - { name: R, required: 1, users: [ana] }',
  'protected_environments:\n  - { name: production, deploy: [{ user: ana }] }',
];

async function savedPlan(fake: FakeGitLab, lines: string) {
  const config = defaults(lines);
  const file = join(directory(), 'plan.json');
  const made = await run(['plan', '--config', config, '--out', file], fake);
  assert.equal(made.code, 1, made.stderr);
  const content = () => JSON.parse(readFileSync(file, 'utf8')) as SavedPlan;
  const use = () => runJson(['apply', '--config', config, '--plan', file, '--yes'], fake);
  const strip = () => {
    const plain = content();
    for (const change of plain.groups.flatMap((group) => group.changes)) {
      delete (change as { identity?: unknown }).identity;
    }
    writeFileSync(file, JSON.stringify(plain));
  };
  return { content, use, strip };
}

test('a saved plan is refused when a name has become another user', async () => {
  for (const lines of NAMES_ANA) {
    const { fake, project, ana } = await paidWorld();
    const { content, use } = await savedPlan(fake, lines);
    const [change] = content().groups[0]!.changes;
    assert.ok(
      change?.identity?.some((pin) => pin.endsWith(`.user:${ana.id}`)),
      lines,
    );
    replace(fake, project, 'ana');
    const done = await use();
    assert.equal(done.document.error?.code, 'plan.stale', lines);
    assert.equal(writes(fake).length, 0);
  }
});

test('a saved plan without identities is only taken when nobody is named', async () => {
  for (const lines of NAMES_ANA) {
    const { fake } = await paidWorld();
    const { use, strip } = await savedPlan(fake, lines);
    strip();
    assert.equal((await use()).document.error?.code, 'plan.stale', lines);
    assert.equal(writes(fake).length, 0);
  }
  const { fake } = await paidWorld();
  const roles = await savedPlan(
    fake,
    'approval_rules:\n  - { name: Anyone, any: true, required: 1 }',
  );
  roles.strip();
  assert.equal((await roles.use()).code, 0);
});

test('a regular rule needs someone who can approve', async () => {
  const { fake, held, ana, team } = await paidWorld();
  const nobody = await planned(fake, 'approval_rules:\n  - { name: R, required: 1 }');
  assert.deepEqual(codes(nobody), ['approval_rules.R incomplete.rule']);
  const free = await planned(fake, 'approval_rules:\n  - { name: R, required: 0 }');
  assert.deepEqual(risks(free), ['approval_rules.R create normal']);
  const short = await planned(fake, 'approval_rules:\n  - { name: R, required: 2, users: [ana] }');
  assert.deepEqual(risks(short), ['approval_rules.R create sensitive']);

  held.rules.push(
    rule(1, 'R', {
      users: [{ id: ana.id, username: 'ana' }],
      groups: [{ id: Number(team['id']), full_path: 'team' }],
    }),
  );
  const dropped = await planned(fake, 'approval_rules:\n  - { name: R, required: 1, groups: [] }');
  assert.deepEqual(risks(dropped), ['approval_rules.R update sensitive']);
});

test('users a rule keeps must still be members', async () => {
  const { fake, held, outsider } = await paidWorld();
  held.rules.push(rule(1, 'R', { users: [{ id: outsider.id, username: 'outsider' }] }));
  const result = await planned(fake, 'approval_rules:\n  - { name: R, required: 2 }');
  assert.deepEqual(codes(result), ['approval_rules.R conflict.not-member']);
  assert.match(result.blocked[0]!.reason, /"outsider" is not a member/);
});

test('a group that does not reach the project is blocked before anything is written', async () => {
  const { fake, state } = await paidWorld();
  fake.group('far');
  state.tags.push({ name: 'v*', create_access_levels: [{ access_level: 40 }] });
  const lines = `protected_branches:
  - { name: main, push: [{ group: far }], merge: maintainers }
protected_tags:
  - { name: "v*", create: [{ group: far }] }
approval_rules:
  - { name: R, required: 1, groups: [far] }
protected_environments:
  - { name: production, deploy: [{ group: far }] }`;
  const done = await apply(fake, defaults(lines));
  assert.deepEqual(endings(done.outcomes), [
    'approval_rules.R blocked conflict.not-member',
    'protected_branches.main blocked conflict.not-member',
    'protected_environments.production blocked conflict.not-member',
    'protected_tags.v* blocked conflict.not-member',
  ]);
  assert.equal(writes(fake).length, 0);
});

test('a group above the project is only taken by an approval rule', async () => {
  const { fake, state } = await paidWorld();
  state.tags.push({ name: 'v*', create_access_levels: [{ access_level: 40 }] });
  const done = await apply(
    fake,
    defaults(`protected_branches:
  - { name: main, push: [{ group: g }], merge: maintainers }
protected_tags:
  - { name: "v*", create: [{ group: g }] }
protected_environments:
  - { name: production, deploy: [{ group: g }] }`),
  );
  assert.deepEqual(endings(done.outcomes), [
    'protected_branches.main blocked conflict.not-member',
    'protected_environments.production blocked conflict.not-member',
    'protected_tags.v* blocked conflict.not-member',
  ]);
  assert.match(done.outcomes[0]?.reason ?? '', /above the project.*cannot be invited/);
  assert.equal(writes(fake).length, 0);
  assert.equal(state.tags[0]?.create_access_levels[0]?.access_level, 40);

  const approval = await planned(
    fake,
    'approval_rules:\n  - { name: R, required: 1, groups: [g] }',
  );
  assert.deepEqual(approval.blocked, []);
});

test('a group the policy shares the project with is named by the next run', async () => {
  const { fake } = await paidWorld();
  fake.group('far');
  const environment = 'protected_environments:\n  - { name: production, deploy: [{ group: far }] }';
  const alone = await planned(fake, environment);
  assert.match(alone.blocked[0]?.reason ?? '', /Invite it first, for example under "shared_with"/);

  const file = defaults(`shared_with: { far: developer }\n${environment}`);
  const first = await apply(fake, file);
  const [blocked] = first.outcomes.filter((outcome) => outcome.status === 'blocked');
  assert.match(blocked?.reason ?? '', /the next run will see it/);
  assert.equal((await apply(fake, file)).code, 0);
});

test('a new rule of one role is sent in the plain form', async () => {
  const { fake } = await paidWorld();
  const file = defaults(
    'protected_branches:\n  - { name: main, push: [{ level: developers }], merge: [{ user: ana }] }',
  );
  assert.equal((await apply(fake, file)).code, 0);
  const sent = writes(fake)[0]?.body as Record<string, unknown>;
  assert.equal(sent['push_access_level'], 30);
  assert.equal(sent['allowed_to_push'], undefined);
  assert.equal(sent['merge_access_level'], undefined);
  assert.equal((sent['allowed_to_merge'] as unknown[]).length, 1);
});

test('Community Edition takes one role per side', async () => {
  const { fake } = await world();
  const roles = '[{ level: developers }, { level: maintainers }]';
  const result = await planned(
    fake,
    `protected_branches:
  - { name: main, push: ${roles}, merge: maintainers }
protected_tags:
  - { name: "v*", create: ${roles} }`,
  );
  assert.deepEqual(codes(result), [
    'protected_branches.main unavailable.setting',
    'protected_tags.v* unavailable.setting',
  ]);
  assert.match(result.blocked[0]!.reason, /Several roles/);
});

test('a tag rule GitLab left otherwise than asked is not called locked', async () => {
  for (const readable of [true, false]) {
    const { fake, state } = await paidWorld();
    state.tags.push({ name: 'v*', create_access_levels: [{ access_level: 40 }] });
    let sent = false;
    fake.lose = ({ method, path, body }) => {
      if (method === 'POST' && path.endsWith('/protected_tags')) {
        if ((body as { name: string }).name !== 'v*') return undefined;
        sent = true;
        state.tags.find((tag) => tag.name === 'v*')!.create_access_levels = [{ access_level: 30 }];
      }
      return undefined;
    };
    fake.force = ({ method, path }) =>
      !readable && sent && method === 'GET' && path.endsWith('/protected_tags')
        ? { status: 500 }
        : undefined;
    const done = await apply(
      fake,
      defaults('protected_tags:\n  - { name: "v*", create: administrators }'),
    );
    const [outcome] = done.outcomes;
    assert.equal(outcome?.status, 'failed');
    assert.doesNotMatch(outcome.reason!, /are locked/);
    assert.match(
      outcome.reason!,
      readable ? /are not locked: GitLab holds .*developers/ : /could not be read/,
    );
  }
});

const HIDDEN = ['Group', 'Deploy key', 'A name of something'];

const hidden = (description: string): Access =>
  ({ access_level: 40, access_level_description: description }) as Access;

test('an entry described as something the token cannot see is never read as a role', async () => {
  for (const description of HIDDEN) {
    const { fake, held, state } = await paidWorld();
    const main = branch('main', 40, 40);
    main.push_access_levels.push(hidden(description));
    state.branches.push(main);
    state.tags.push({ name: 'v*', create_access_levels: [hidden(description)] });
    held.environments.push({
      name: 'production',
      deploy_access_levels: [{ id: 1, ...hidden(description) } as never],
      approval_rules: [],
    });
    const removal = await planned(
      fake,
      `protected_branches:
  - { name: main, state: absent }
protected_tags:
  - { name: "v*", state: absent }
protected_environments:
  - { name: production, state: absent }`,
    );
    const all = [
      'protected_branches.main conflict.access-levels',
      'protected_environments.production conflict.access-levels',
      'protected_tags.v* conflict.access-levels',
    ];
    assert.deepEqual(codes(removal), all, description);
    const changed = await planned(
      fake,
      `protected_branches:
  - { name: main, push: maintainers }
protected_tags:
  - { name: "v*", create: maintainers }
protected_environments:
  - { name: production, deploy: [{ level: maintainers }] }`,
    );
    assert.deepEqual(codes(changed), all, description);
  }
});

test('the description of the level itself is a role', async () => {
  const { fake, state } = await paidWorld();
  const main = branch('main', 40, 40);
  main.push_access_levels = [hidden('Maintainers')];
  state.branches.push(main);
  const result = await planned(fake, 'protected_branches:\n  - { name: main, push: maintainers }');
  assert.deepEqual([result.changes, result.blocked], [[], []]);
});

test('a group that also lets in inherited members is pointed out', async () => {
  const { fake, held, team } = await paidWorld();
  const entry = { id: 1, access_level: 40, group_id: Number(team['id']) };
  held.environments.push({
    name: 'production',
    deploy_access_levels: [{ ...entry, group_inheritance_type: 1 }],
    approval_rules: [],
  });
  const file = defaults(
    'protected_environments:\n  - { name: production, deploy: [{ group: team }] }',
  );
  const done = await run(['plan', '--config', file], fake);
  assert.match(done.stderr, /the group "team" also lets in the members/);
});

test('a branch or a user named twice is sent once', async () => {
  const { fake, state } = await paidWorld();
  state.branches.push(branch('main', 40, 40));
  const file = defaults(
    'approval_rules:\n  - { name: R, required: 1, users: [ana, ANA], branches: [main, main] }',
  );
  assert.equal((await apply(fake, file)).code, 0);
  const sent = writes(fake)[0]?.body as { protected_branch_ids: number[]; user_ids: number[] };
  assert.equal(sent.protected_branch_ids.length, 1);
  assert.equal(sent.user_ids.length, 1);
});

test('what GitLab leaves out of a protection is unreadable', async () => {
  for (const [path, body, lines] of [
    [
      '/protected_environments',
      [{ name: 'production', approval_rules: [] }],
      'protected_environments:\n  - { name: production, deploy: [{ level: maintainers }] }',
    ],
    [
      '/protected_environments',
      [{ name: 'production', deploy_access_levels: [] }],
      'protected_environments:\n  - { name: production, deploy: [{ level: maintainers }] }',
    ],
    [
      '/approval_rules',
      [{ id: 1, name: 'R', rule_type: 'regular', approvals_required: 1 }],
      'approval_rules:\n  - { name: R, required: 1 }',
    ],
  ] as const) {
    const { fake } = await paidWorld();
    fake.lose = (request) =>
      request.method === 'GET' && request.path.endsWith(path) ? { status: 200, body } : undefined;
    const done = await run(['plan', '--config', defaults(lines)], fake);
    assert.equal(done.code, 4, done.stdout);
    assert.match(done.stdout, /GitLab did not (return|say)/);
  }
});

test('a search that answers with someone else finds nobody', async () => {
  for (const found of [
    { id: 1, username: 'another' },
    { id: 'one', username: 'ana' },
  ]) {
    const { fake } = await paidWorld();
    fake.lose = ({ path }) =>
      path.startsWith('/users') ? { status: 200, body: [found] } : undefined;
    const rules = await planned(
      fake,
      'approval_rules:\n  - { name: R, required: 1, users: [ana] }',
    );
    assert.deepEqual(codes(rules), ['approval_rules.R unknown.user']);
  }
  const { fake } = await world();
  fake.lose = ({ path }) =>
    path.startsWith('/users') ? { status: 200, body: [{ id: 1, username: 'another' }] } : undefined;
  assert.deepEqual(codes(await planned(fake, 'members: { newcomer: developer }')), [
    'members.newcomer unknown.user',
  ]);
});
