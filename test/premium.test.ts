import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { parse } from 'yaml';
import type { PlanResult } from '../src/types/index.js';
import { apply, defaults, endings, plan, world, writes } from './support/apply-world.js';
import { branch } from './support/fake-resources.js';
import { directory, run, runJson } from './support/harness.js';
import { paidWorld, settled } from './support/premium-world.js';

const risks = (result: PlanResult): string[] =>
  result.changes.map(({ key, action, risk }) => `${key} ${action} ${risk}`).sort();

const codes = (result: PlanResult): string[] =>
  result.blocked.map(({ key, code }) => `${key} ${code}`).sort();

const nothingLeft = (result: PlanResult): void => {
  assert.deepEqual(result.changes, []);
  assert.deepEqual(result.blocked, []);
};

test('push rules are created, then updated with only what differs', async () => {
  const { fake, held } = await paidWorld();
  const first = await settled(
    fake,
    `push_rules:
  prevent_secrets: true
  commit_message: "^JIRA-"
  max_file_size: 10
  deny_delete_tag: false`,
  );
  assert.equal(first.code, 0, first.stdout);
  assert.equal(held.pushRule?.['commit_message_regex'], '^JIRA-');
  assert.deepEqual(
    writes(fake).map(({ method }) => method),
    ['POST'],
  );
  nothingLeft(first.after);

  const file = defaults(`push_rules:
  prevent_secrets: false
  commit_message: ""
  max_file_size: 0
  member_check: true`);
  const planned = await plan(fake, file);
  assert.deepEqual(risks(planned.result), [
    'push_rules.commit_message update sensitive',
    'push_rules.max_file_size update sensitive',
    'push_rules.member_check update normal',
    'push_rules.prevent_secrets update sensitive',
  ]);
  fake.requests.length = 0;
  const applied = await apply(fake, file);
  assert.equal(applied.code, 0, applied.stdout);
  const [sent] = writes(fake);
  assert.equal(sent?.method, 'PUT');
  assert.ok(!Object.hasOwn(sent?.body as object, 'deny_delete_tag'));
  nothingLeft((await plan(fake, file)).result);
});

test('a push rule never configured reads as the string "null" too', async () => {
  const { fake } = await paidWorld();
  fake.lose = ({ path, method }) =>
    method === 'GET' && path.endsWith('/push_rule') ? { status: 200, body: '"null"' } : undefined;
  const file = defaults('push_rules: { deny_delete_tag: false, max_file_size: 5 }');
  assert.deepEqual(risks((await plan(fake, file)).result), [
    'push_rules.max_file_size create normal',
  ]);
});

test('approval settings are inverted where GitLab says the opposite', async () => {
  const { fake, held } = await paidWorld();
  const done = await settled(
    fake,
    `approvals:
  committer_approval: false
  overrides_per_merge_request: false
  author_approval: true
  reset_on_push: false
  reset_code_owners: true`,
  );
  assert.equal(done.code, 0, done.stdout);
  assert.equal(held.approvals['merge_requests_disable_committers_approval'], true);
  assert.equal(held.approvals['disable_overriding_approvers_per_merge_request'], true);
  nothingLeft(done.after);
  const loosened = await plan(
    fake,
    defaults('approvals: { committer_approval: true, require_reauthentication: true }'),
  );
  assert.deepEqual(risks(loosened.result), [
    'approvals.committer_approval update sensitive',
    'approvals.require_reauthentication update normal',
  ]);
});

test('reset_code_owners cannot go with reset_on_push', async () => {
  const { fake } = await paidWorld();
  const both = defaults('approvals: { reset_on_push: true, reset_code_owners: true }');
  const invalid = await run(['config', 'validate', '--config', both], fake);
  assert.equal(invalid.code, 2);
  assert.match(invalid.stderr, /needs "approvals.reset_on_push" to be false/);

  const one = await plan(fake, defaults('approvals: { reset_code_owners: true }'));
  assert.deepEqual(codes(one.result), ['approvals.reset_code_owners incomplete.rule']);
});

test('a setting that a group locks fails instead of passing', async () => {
  const { fake } = await paidWorld();
  fake.ignore = ({ path }) => path.endsWith('/approvals');
  const done = await apply(fake, defaults('approvals: { author_approval: true }'));
  assert.deepEqual(endings(done.outcomes), ['approvals.author_approval failed verify.mismatch']);
});

test('approval rules are created, changed and removed', async () => {
  const { fake, held, ana, bo, team, state } = await paidWorld();
  state.branches.push(branch('release', 40, 40));
  const first = await settled(
    fake,
    `protected_branches:
  - { name: main, push: no one, merge: maintainers }
approval_rules:
  - { name: Security, required: 2, users: [ana], groups: [team], branches: [main, release] }
  - { name: Anyone, any: true, required: 1 }`,
  );
  assert.equal(first.code, 0, first.stdout);
  const [security] = held.rules;
  assert.deepEqual(
    security?.users.map((user) => user.id),
    [ana.id],
  );
  assert.deepEqual(
    security?.groups.map((group) => group.id),
    [team['id']],
  );
  assert.equal(security?.protected_branches.length, 2);
  nothingLeft(first.after);

  const file = defaults(`approval_rules:
  - { name: Security, required: 1, users: [ana, bo], branches: all protected }
  - { name: Anyone, state: absent }`);
  const changed = await plan(fake, file);
  assert.deepEqual(risks(changed.result), [
    'approval_rules.Anyone delete sensitive',
    'approval_rules.Security update sensitive',
  ]);
  fake.requests.length = 0;
  const applied = await apply(fake, file);
  assert.equal(applied.code, 0, applied.stdout);
  const [put] = writes(fake);
  assert.deepEqual((put?.body as { group_ids: number[] }).group_ids, [team['id']]);
  assert.deepEqual((put?.body as { user_ids: number[] }).user_ids, [ana.id, bo.id]);
  assert.equal(held.rules.length, 1);
  nothingLeft((await plan(fake, file)).result);

  const kept = await plan(fake, defaults('approval_rules:\n  - { name: Security, required: 1 }'));
  nothingLeft(kept.result);
});

test('branches of a rule are compared as what they cover', async () => {
  const { fake, state } = await paidWorld();
  state.branches.push(branch('main', 40, 40), branch('next', 40, 40));
  const rules = (branches: string) =>
    defaults(`approval_rules:\n  - { name: R, required: 1, users: [ana], branches: ${branches} }`);
  assert.equal((await apply(fake, rules('[]'))).code, 0);
  const risk = async (to: string) => (await plan(fake, rules(to))).result.changes[0]?.risk;
  assert.equal(await risk('all protected'), 'sensitive');
  assert.equal((await apply(fake, rules('[main, next]'))).code, 0);
  assert.equal(await risk('[main]'), 'sensitive');
  assert.equal(await risk('all protected'), 'normal');
});

test('approval rules that cannot be managed or resolved are blocked', async () => {
  const { fake, held } = await paidWorld();
  const rule = {
    rule_type: 'regular',
    approvals_required: 1,
    users: [],
    groups: [],
    applies_to_all_protected_branches: false,
    protected_branches: [],
    contains_hidden_groups: false,
  };
  held.rules.push(
    { ...rule, id: 1, name: 'Report', rule_type: 'report_approver' },
    { ...rule, id: 2, name: 'Twice' },
    { ...rule, id: 3, name: 'Twice' },
    { ...rule, id: 4, name: 'Hidden', contains_hidden_groups: true },
    { ...rule, id: 5, name: 'Gone', contains_hidden_groups: true },
    { ...rule, id: 6, name: 'All Members', rule_type: 'any_approver' },
  );
  const file = defaults(`approval_rules:
  - { name: Report, required: 2 }
  - { name: Twice, required: 2 }
  - { name: Hidden, groups: [team] }
  - { name: Gone, state: absent }
  - { name: All Members, required: 2 }
  - { name: Stranger, required: 1, users: [nobody] }
  - { name: Outsider, required: 1, users: [outsider] }
  - { name: Nowhere, required: 1, groups: [no/group] }
  - { name: Loose, required: 1, users: [ana], branches: [feature] }
  - { name: Empty }`);
  const done = await plan(fake, file);
  assert.deepEqual(codes(done.result), [
    'approval_rules.All Members conflict.rule-type',
    'approval_rules.Empty incomplete.rule',
    'approval_rules.Gone conflict.hidden',
    'approval_rules.Hidden conflict.hidden',
    'approval_rules.Loose unknown.branch',
    'approval_rules.Nowhere unknown.group',
    'approval_rules.Outsider conflict.not-member',
    'approval_rules.Report conflict.rule-type',
    'approval_rules.Stranger unknown.user',
    'approval_rules.Twice conflict.duplicate',
  ]);
  assert.deepEqual(done.result.changes, []);

  const removed = await plan(
    fake,
    defaults(`protected_branches:
  - { name: main, state: absent }
approval_rules:
  - { name: Loose, required: 1, users: [ana], branches: [main] }`),
  );
  assert.deepEqual(codes(removed.result), ['approval_rules.Loose unknown.branch']);

  const other = await apply(fake, defaults('approval_rules:\n  - { name: Hidden, required: 2 }'), [
    '--yes',
  ]);
  assert.equal(other.code, 0, other.stdout);
  assert.equal(held.rules.find((item) => item.id === 4)?.contains_hidden_groups, true);

  const any = await plan(
    fake,
    defaults('approval_rules:\n  - { name: Any, any: true, required: 1 }'),
  );
  assert.deepEqual(risks(any.result), ['approval_rules.Any update normal']);
});

test('a rule whose branch could not be protected waits, and a dropped user fails', async () => {
  const { fake, held, project, ana } = await paidWorld();
  const file = defaults(`protected_branches:
  - { name: main, push: no one, merge: maintainers }
approval_rules:
  - { name: A, required: 1, users: [ana], branches: [main] }
  - { name: B, required: 1, users: [ana] }`);
  fake.force = ({ method, path }) =>
    method === 'POST' && path.endsWith('/protected_branches') ? { status: 500 } : undefined;
  fake.ignore = () => false;
  fake.lose = ({ method, path }) => {
    if (method === 'POST' && path.endsWith('/approval_rules')) {
      for (const rule of held.rules) rule.users = [];
    }
    return undefined;
  };
  const done = await apply(fake, file);
  assert.deepEqual(endings(done.outcomes), [
    'approval_rules.A blocked blocked.prerequisite',
    'approval_rules.B failed verify.mismatch',
    'protected_branches.main failed gitlab.unavailable',
  ]);
  assert.ok(project['id'] && ana.id);
});

test('environments are changed in place, additions before removals', async () => {
  const { fake, held, ana, team } = await paidWorld();
  const first = await settled(
    fake,
    `protected_environments:
  - name: production
    deploy: [{ level: maintainers }, { user: ana }]
    approvals: [{ group: team, required: 2 }]`,
  );
  assert.equal(first.code, 0, first.stdout);
  nothingLeft(first.after);
  const [environment] = held.environments;
  assert.equal(environment?.deploy_access_levels.length, 2);
  assert.equal(environment?.approval_rules[0]?.required_approvals, 2);

  const file = defaults(`protected_environments:
  - name: production
    deploy: [{ level: developers }, { user: bo }]
    approvals: [{ group: team, required: 1 }]`);
  const changed = await plan(fake, file);
  assert.deepEqual(risks(changed.result), ['protected_environments.production update sensitive']);
  fake.requests.length = 0;
  const applied = await apply(fake, file);
  assert.equal(applied.code, 0, applied.stdout);
  const [put] = writes(fake);
  assert.equal(put?.method, 'PUT');
  const items = (put?.body as { deploy_access_levels: { _destroy?: boolean }[] })
    .deploy_access_levels;
  assert.deepEqual(
    items.map((item) => item._destroy === true),
    [false, false, true, true],
  );
  nothingLeft((await plan(fake, file)).result);
  assert.ok(ana.id && team['id']);

  const gone = await settled(
    fake,
    'protected_environments:\n  - { name: production, state: absent }',
  );
  assert.equal(gone.code, 0, gone.stdout);
  assert.equal(held.environments.length, 0);
  nothingLeft(gone.after);
});

test('what an environment holds and the file cannot say is never dropped', async () => {
  const { fake, held, team } = await paidWorld();
  held.environments.push({
    name: 'production',
    deploy_access_levels: [
      { id: 1, access_level: 40, group_id: Number(team['id']), group_inheritance_type: 1 },
      { id: 2, access_level: 40 },
    ],
    approval_rules: [],
  });
  const env = (body: string) =>
    defaults(`protected_environments:\n  - { name: production, ${body} }`);
  nothingLeft((await plan(fake, env('deploy: [{ group: team }, { level: maintainers }]'))).result);
  nothingLeft((await plan(fake, env('approvals: []'))).result);
  for (const body of ['deploy: [{ level: maintainers }]', 'state: absent']) {
    assert.deepEqual(codes((await plan(fake, env(body))).result), [
      'protected_environments.production conflict.access-levels',
    ]);
  }
  assert.deepEqual(
    codes(
      (await plan(fake, defaults('protected_environments:\n  - { name: staging, approvals: [] }')))
        .result,
    ),
    ['protected_environments.staging incomplete.rule'],
  );
});

test('protected branches and tags take users and groups as sets', async () => {
  const { fake, state, bo, ana, team } = await paidWorld();
  const first = await settled(
    fake,
    `protected_branches:
  - name: main
    push: [{ user: ana }, { group: team }]
    merge: [{ level: maintainers }]
protected_tags:
  - { name: "v*", create: [{ user: ana }] }`,
  );
  assert.equal(first.code, 0, first.stdout);
  nothingLeft(first.after);

  const file = defaults(`protected_branches:
  - name: main
    push: [{ user: bo }, { group: team }]
    merge: maintainers
protected_tags:
  - { name: "v*", create: [{ user: ana }, { user: bo }] }`);
  assert.deepEqual(risks((await plan(fake, file)).result), [
    'protected_branches.main update sensitive',
    'protected_tags.v* update sensitive',
  ]);
  const applied = await apply(fake, file);
  assert.equal(applied.code, 0, applied.stdout);
  const [rule] = state.branches;
  assert.deepEqual(
    rule?.push_access_levels.map((entry) => entry.user_id ?? entry.group_id).sort(),
    [bo.id, team['id']].sort(),
  );
  assert.equal(state.tags.length, 1);
  assert.equal(state.tags[0]?.create_access_levels.length, 2);
  nothingLeft((await plan(fake, file)).result);
  assert.ok(ana.id);
});

test('a single level stays blocked where the rule holds people', async () => {
  const { fake, state, ana } = await paidWorld();
  const held = branch('main', 40, 40);
  held.push_access_levels.push({ user_id: ana.id });
  state.branches.push(held);
  state.tags.push({ name: 'v*', create_access_levels: [{ user_id: ana.id }] });
  const done = await plan(
    fake,
    defaults(`protected_branches:
  - { name: main, push: developers }
protected_tags:
  - { name: "v*", create: maintainers }`),
  );
  assert.deepEqual(codes(done.result), [
    'protected_branches.main conflict.access-levels',
    'protected_tags.v* conflict.access-levels',
  ]);
  const listed = await plan(
    fake,
    defaults(`protected_branches:
  - { name: main, push: developers, merge: [{ level: maintainers }] }`),
  );
  assert.deepEqual(codes(listed.result), ['protected_branches.main conflict.access-levels']);
});

test('people a rule cannot name are blocked, and Community Edition takes none', async () => {
  const { fake } = await paidWorld();
  const file = defaults(`protected_branches:
  - { name: main, push: [{ user: outsider }], merge: maintainers }
protected_tags:
  - { name: "v*", create: [{ user: nobody }] }`);
  assert.deepEqual(codes((await plan(fake, file)).result), [
    'protected_branches.main conflict.not-member',
    'protected_tags.v* unknown.user',
  ]);
  fake.metadata = { version: '19.7.0', enterprise: false };
  assert.deepEqual(codes((await plan(fake, file)).result), [
    'protected_branches.main unavailable.setting',
    'protected_tags.v* unavailable.setting',
  ]);
});

const EVERY = `labels:
  - { name: kept, color: "#112233" }
push_rules: { deny_delete_tag: true }
approvals: { author_approval: false, reset_on_push: false }
approval_rules:
  - { name: R, required: 1, users: [ana] }
protected_environments:
  - { name: production, deploy: [{ level: maintainers }] }`;

test('families that GitLab does not offer are blocked and the rest goes on', async () => {
  const { fake, state } = await world();
  const done = await apply(fake, defaults(EVERY));
  assert.equal(done.code, 4, done.stdout);
  assert.deepEqual(endings(done.outcomes), [
    'approval_rules blocked unavailable.setting',
    'approvals blocked unavailable.setting',
    'labels.kept applied',
    'protected_environments blocked unavailable.setting',
    'push_rules blocked unavailable.setting',
  ]);
  assert.match(done.outcomes[0]?.reason ?? '', /need GitLab Premium.*Community Edition/);
  assert.equal(state.labels.length, 1);

  fake.metadata = { version: '19.7.0-ee', enterprise: true, plan: 'ultimate' };
  fake.force = ({ path }) =>
    /push_rule|approval|environments/.test(path) ? { status: 403 } : undefined;
  const refused = await plan(fake, defaults(EVERY));
  assert.equal(refused.result.blocked.length, 4);
  assert.match(refused.result.blocked[0]?.reason ?? '', /role of the token may be too low/);

  fake.force = ({ path }) => (path.endsWith('/push_rule') ? { status: 500 } : undefined);
  const broken = await run(['plan', '--config', defaults(EVERY)], fake);
  assert.equal(broken.code, 5);
});

test('a write GitLab refuses fails that family only', async () => {
  const { fake } = await paidWorld();
  fake.force = ({ method, path }) =>
    method !== 'GET' && /push_rule|approval_rules|environments/.test(path)
      ? { status: 400, body: { message: 'refused' } }
      : undefined;
  const done = await apply(fake, defaults(EVERY));
  assert.deepEqual(endings(done.outcomes), [
    'approval_rules.R failed gitlab.invalid',
    'approvals.reset_on_push applied',
    'labels.kept applied',
    'protected_environments.production failed gitlab.invalid',
    'push_rules.deny_delete_tag failed gitlab.invalid',
  ]);
});

test('init adopts what a Premium project holds, and leaves out what it cannot say', async () => {
  const { fake, held, state, ana, team } = await paidWorld();
  const done = await settled(
    fake,
    `push_rules: { prevent_secrets: true }
approvals: { committer_approval: false }
protected_branches:
  - { name: main, push: [{ user: ana }, { group: team }], merge: maintainers }
protected_tags:
  - { name: "v*", create: [{ user: ana }] }
approval_rules:
  - { name: R, required: 1, users: [ana], branches: [main] }
protected_environments:
  - { name: production, deploy: [{ user: ana }], approvals: [{ group: team, required: 1 }] }`,
  );
  assert.equal(done.code, 0, done.stdout);
  held.rules.push({ ...held.rules[0]!, id: 90, name: 'Scan', rule_type: 'code_owner' });
  held.environments.push({
    name: 'odd',
    deploy_access_levels: [
      { id: 9, access_level: 40, group_id: Number(team['id']), group_inheritance_type: 1 },
    ],
    approval_rules: [],
  });
  const out = join(directory(), 'kitsuform.yml');
  const written = await run(['init', '--group', 'g', '--out', out], fake);
  assert.equal(written.code, 0, written.stderr);
  assert.match(written.stderr, /approval rule "Scan": GitLab keeps it itself/);
  assert.match(written.stderr, /protected environment "odd"/);
  const again = await plan(fake, out);
  nothingLeft(again.result);
  const shown = await run(['inspect', 'config', '--project', 'g/p', '--config', out], fake);
  assert.match(shown.stdout, /approval_rules/);
  assert.match(shown.stdout, /push_rules\.prevent_secrets/);
  assert.ok(ana.id && state.branches.length);

  fake.force = ({ path }) => (path.endsWith('/approval_rules') ? { status: 403 } : undefined);
  const partial = await run(['init', '--group', 'g'], fake);
  assert.match(partial.stderr, /approval rules: GitLab does not let the token read them/);
  const document = parse(partial.stdout) as { version: number };
  assert.equal(document.version, 1);
});

test('a plan with the new families is saved and applied as reviewed', async () => {
  const { fake } = await paidWorld();
  const file = defaults(EVERY);
  const saved = join(directory(), 'plan.json');
  assert.equal((await run(['plan', '--config', file, '--out', saved], fake)).code, 1);
  const done = await runJson(['apply', '--config', file, '--plan', saved, '--yes'], fake);
  assert.equal(done.code, 0, done.stdout);
  nothingLeft((await plan(fake, file)).result);
});

test('the policy refuses lists and names it cannot use', async () => {
  const { fake } = await paidWorld();
  const file = defaults(`protected_branches:
  - { name: a, push: [] }
  - { name: b, push: [{ level: developers, user: x }] }
  - { name: c, push: [{ user: x }, { user: X }] }
  - { name: d, push: owners }
protected_environments:
  - { name: p, deploy: developers }
  - { name: q, deploy: [{ level: no one }], approvals: [{ level: developers }] }
approval_rules:
  - { name: A, any: true, users: [ana] }
  - { name: B, any: true }
  - { name: B, users: [".."], groups: ["a/../b"], branches: some }`);
  const done = await run(['config', 'validate', '--config', file], fake);
  assert.equal(done.code, 2);
  for (const said of [
    /a list of roles, users and groups/,
    /exactly one of "level", "user" and "group"/,
    /names one of them twice/,
    /needs "required"/,
    /takes no "users" or "groups"/,
    /more than one rule with "any"/,
    /names "B" twice/,
    /each a username/,
    /each a path/,
    /"all protected" or a list of branch names/,
  ]) {
    assert.match(done.stderr, said);
  }
});

test('a role that lets more deploy is sensitive, and lists come in a steady order', async () => {
  const { fake, state, ana, bo } = await paidWorld();
  const env = (name: string, level: string) =>
    `  - { name: ${name}, deploy: [{ level: ${level} }] }`;
  const first = `protected_environments:\n${env('a', 'maintainers')}\n${env('b', 'maintainers')}`;
  assert.equal((await settled(fake, first)).code, 0);
  const risk = async (lines: string) => risks((await plan(fake, defaults(lines))).result);
  assert.deepEqual(
    await risk(`protected_environments:
  - { name: a, state: absent }
${env('b', 'developers')}`),
    ['protected_environments.a delete sensitive', 'protected_environments.b update sensitive'],
  );
  assert.deepEqual(await risk(`protected_environments:\n${env('b', 'administrators')}`), [
    'protected_environments.b update normal',
  ]);

  const rules = `approval_rules:
  - { name: R, required: 1, users: [bo, ana] }
protected_tags:
  - { name: "v*", create: [{ user: bo }, { user: ana }] }`;
  const { result } = await plan(fake, defaults(rules));
  const [tag, rule] = result.changes.map((change) => JSON.stringify(change.to));
  assert.equal(tag, '{"create":[{"user":"ana"},{"user":"bo"}]}');
  assert.match(rule ?? '', /"users":\["ana","bo"\]/);

  const held = branch('main', 40, 40);
  state.branches.push({
    ...held,
    unprotect_access_levels: [{ access_level: 30 }],
  } as typeof held);
  const removal = 'protected_branches:\n  - { name: main, state: absent }';
  assert.deepEqual(codes((await plan(fake, defaults(removal))).result), [
    'protected_branches.main conflict.access-levels',
  ]);
  assert.ok(ana.id && bo.id);
});

test('init writes several rules and the groups of each', async () => {
  const { fake } = await paidWorld();
  const done = await settled(
    fake,
    `approval_rules:
  - { name: B, required: 1, groups: [team] }
  - { name: A, required: 1, users: [ana] }
protected_environments:
  - { name: b, deploy: [{ group: team }] }
  - { name: a, deploy: [{ level: developers }] }`,
  );
  assert.equal(done.code, 0, done.stdout);
  const written = await run(['init', '--group', 'g'], fake);
  const document = parse(written.stdout) as {
    groups: { g: { projects: { p: Record<string, { name: string }[]> } } };
  };
  const { p } = document.groups.g.projects;
  assert.deepEqual(
    p['approval_rules']?.map((rule) => rule.name),
    ['A', 'B'],
  );
  assert.deepEqual(
    p['protected_environments']?.map((rule) => rule.name),
    ['a', 'b'],
  );
});
