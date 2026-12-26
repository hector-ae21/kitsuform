import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apply, defaults, endings, plan, world, writes } from './support/apply-world.js';
import { policy, run } from './support/harness.js';

const unlicensed = { version: '19.7.0-ee', enterprise: true, plan: 'free' };

test('without a license, what needs one is blocked although GitLab answers for it', async () => {
  const { fake } = await world();
  fake.metadata = unlicensed;
  const file = defaults(
    [
      'push_rules: { prevent_secrets: true }',
      'approvals: { reset_on_push: true }',
      'approval_rules: [{ name: Anyone, any: true, required: 1 }]',
      'protected_environments: [{ name: production, deploy: [{ level: maintainers }] }]',
      'protected_branches: [{ name: main, push: [{ user: ana }], merge: maintainers }]',
      'protected_tags: [{ name: v1, create: [{ user: ana }] }]',
    ].join('\n'),
  );
  const done = await apply(fake, file);
  assert.equal(done.code, 4, done.stdout);
  const blocked = [
    'approval_rules',
    'approvals',
    'protected_branches.main',
    'protected_environments',
    'protected_tags.v1',
    'push_rules',
  ];
  const keys = done.outcomes.map(({ key, code }) => `${key} ${code}`).sort();
  assert.deepEqual(
    keys,
    blocked.map((key) => `${key} unavailable.setting`),
  );
  assert.equal(writes(fake).length, 0);
});

test('without a license a group webhook is not made, and one GitLab holds can be removed', async () => {
  const { fake } = await world();
  fake.metadata = unlicensed;
  const group = fake.groups.find((entry) => entry['full_path'] === 'g')!;
  const hooks = (state: string) =>
    `version: 1\ngroups:\n  g:\n    webhooks: [{ url: "https://example.com/h"${state} }]\n`;
  const made = await apply(fake, policy(hooks('')));
  assert.deepEqual(endings(made.outcomes), [
    'webhooks.https://example.com/h blocked unavailable.setting',
  ]);
  assert.equal(writes(fake).length, 0);
  fake.of(group).hooks.push({ id: 1, url: 'https://example.com/h' });
  assert.equal((await plan(fake, policy(hooks(', state: absent')))).result.changes.length, 1);
});

test('init leaves out what an instance without a license does not have', async () => {
  const { fake } = await world();
  fake.metadata = unlicensed;
  const done = await run(['init', '--group', 'g'], fake);
  assert.equal(done.code, 0, done.stderr);
  assert.doesNotMatch(done.stdout, /push_rules|approval|protected_environments/);
  assert.equal(fake.requests.filter(({ path }) => /push_rule|approval/.test(path)).length, 0);
});
