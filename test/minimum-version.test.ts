import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { CODES } from '../src/codes.js';
import { readInstance, versionWarning } from '../src/gitlab/instance.js';
import { MINIMUM_GITLAB_VERSION } from '../src/gitlab/minimum-version.js';
import { KEYS_AT_CREATION } from '../src/resources/protected-branches/adapter.js';
import { apply, defaults, endings, plan, world, writes } from './support/apply-world.js';
import { TOKEN } from './support/fake-gitlab.js';
import { policy, run, runJson } from './support/harness.js';

const at = (version: string) => versionWarning({ version, edition: 'CE' });

const read = (path: string): string =>
  readFileSync(fileURLToPath(new URL(`../../${path}`, import.meta.url)), 'utf8');

test('an instance older than the oldest supported version is warned about, not stopped', async () => {
  const [major = 0, minor = 0] = MINIMUM_GITLAB_VERSION.split('.').map(Number);
  assert.equal(at(`${major - 1}.11.9-ee`)?.code, 'instance.unsupported-version');
  assert.ok(at(minor > 0 ? `${major}.${minor - 1}.0` : `${major - 1}.99.0`));
  for (const version of [MINIMUM_GITLAB_VERSION, `${major}.${minor + 1}.0`, `${major + 1}.0.0`]) {
    assert.equal(at(version), undefined, version);
  }
  assert.equal(at('unknown'), undefined);

  const { fake } = await world();
  fake.metadata = { version: '15.2.0', enterprise: false };
  const done = await run(['plan', '--config', defaults('merge: { method: ff }')], fake);
  assert.equal(done.code, 1, done.stderr);
  assert.match(done.stderr, /instance\.unsupported-version.*15\.2\.0/);
});

test('an instance that answers without data is asked once more', async () => {
  const answers = (...values: unknown[]) => ({
    get: () => Promise.resolve(values.shift()),
    getAll: () => Promise.resolve([]),
  });
  const found = await readInstance(answers(null, { version: '19.1.0', enterprise: false }));
  assert.equal(found.version, '19.1.0');
  await assert.rejects(readInstance(answers(null, null)), {
    name: 'GitLabError',
    kind: 'protocol',
    message: /without data/,
  });
});

test('a webhook event that the instance does not have is blocked, not written', async () => {
  const { fake } = await world();
  fake.metadata = { version: '18.1.0', enterprise: false };
  const policy = defaults('webhooks: [{ url: "https://example.com/h", events: [milestones] }]');
  const done = await run(['apply', '--config', policy, '--yes', '--format', 'json'], fake);
  assert.equal(done.code, 4, done.stderr);
  assert.match(done.stdout, /unavailable\.setting/);
  assert.match(done.stdout, /arrived in 18\.2\.0/);
  assert.equal(writes(fake).length, 0);
});

test('deploy keys are not put on a new rule where GitLab would ignore them', async () => {
  const { fake } = await world();
  const lines = [
    'deploy_keys: [{ title: ci, key: "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIMxbVwv2Fx1TNr3Rk5aEiXq4ZlMHn0K8yMcD5qZ1cVb", can_push: true }]',
    'protected_branches: [{ name: stable, push: no one, merge: maintainers, deploy_keys: [ci] }]',
  ];
  const file = defaults(lines.join('\n'));
  fake.metadata = { version: '18.8.0', enterprise: false };
  const old = await plan(fake, file);
  assert.equal(old.code, 4, old.stdout);
  assert.deepEqual(
    old.result.blocked.map(({ key, code }) => [key, code]),
    [['protected_branches.stable', 'unavailable.setting']],
  );
  fake.metadata = { version: KEYS_AT_CREATION, enterprise: false };
  assert.equal((await plan(fake, file)).result.blocked.length, 0);
});

test('a scoped variable of a group is not made where GitLab would drop its scope', async () => {
  const { fake } = await world();
  const file = policy(
    'version: 1\ngroups:\n  g:\n    variables: [{ key: SHARED, value_from: V, environment: "review/*" }]\n',
  );
  const settings = { env: { KITSUFORM_HOST: fake.url, KITSUFORM_TOKEN: TOKEN, V: 'a-value' } };

  fake.metadata = { version: '19.7.0-ee', enterprise: false };
  const unpaid = await apply(fake, file, ['--yes'], settings);
  assert.equal(unpaid.code, 4, unpaid.stdout);
  assert.deepEqual(endings(unpaid.outcomes), [
    'variables.SHARED@review/* blocked unavailable.setting',
  ]);
  assert.equal(writes(fake).length, 0);
  assert.doesNotMatch(unpaid.stdout, /visible to every environment/);

  const group = fake.groups.find((entry) => entry['full_path'] === 'g')!;
  fake.of(group).variables.push({
    key: 'SHARED',
    value: 'a-value',
    environment_scope: '*',
    variable_type: 'env_var',
    masked: false,
    hidden: false,
    protected: false,
    raw: false,
    description: null,
  });
  const held = await apply(fake, file, ['--yes'], settings);
  assert.match(held.stdout, /visible to every environment/);
  fake.of(group).variables.length = 0;

  fake.metadata = { version: '19.7.0-ee', enterprise: true };
  const paid = await apply(fake, file, ['--yes'], settings);
  assert.equal(paid.code, 0, paid.stdout);
});

test('warnings are in the JSON document, which always has the list', async () => {
  const { fake } = await world();
  const file = defaults('merge: { method: ff }');
  assert.deepEqual((await plan(fake, file)).document.warnings, []);
  fake.metadata = { version: '17.0.0', enterprise: false };
  for (const command of ['plan', 'audit', 'apply']) {
    const yes = command === 'apply' ? ['--yes'] : [];
    const done = await runJson([command, '--config', file, ...yes], fake);
    const codes = done.document.warnings.map((warning) => warning.code);
    assert.ok(codes.includes('instance.unsupported-version'), command);
  }
});

test('the one spelling of no one is named to who writes the old one', async () => {
  const file = policy('version: 1\ngroups:\n  g:\n    settings: { project_creation: noone }\n');
  const done = await run(['config', 'validate', '--config', file]);
  assert.equal(done.code, 2);
  assert.match(done.stderr, /no one, owner/);

  const { fake } = await world();
  const good = policy('version: 1\ngroups:\n  g:\n    settings: { project_creation: no one }\n');
  const group = fake.groups.find((entry) => entry['full_path'] === 'g')!;
  group['project_creation_level'] = 'developer';
  const applied = await apply(fake, good);
  assert.equal(applied.code, 0, applied.stdout);
  assert.equal(group['project_creation_level'], 'noone');
  assert.equal((await plan(fake, good)).code, 0);
});

test('the documentation and the compatibility run use the one minimum version', () => {
  assert.ok(
    read('docs/en/releases/compatibility.md').includes(`${MINIMUM_GITLAB_VERSION} or newer`),
  );
  assert.ok(read('.github/workflows/compatibility.yml').includes('MINIMUM_GITLAB_VERSION'));
});

test('every code is listed in the documentation of the codes', () => {
  const listed = read('docs/en/reference/codes.md');
  assert.deepEqual(
    CODES.filter((code) => !listed.includes(`\`${code}\``)),
    [],
  );
});
