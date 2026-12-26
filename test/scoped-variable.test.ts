import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apply, endings, plan, writes } from './support/apply-world.js';
import type { FakeGitLab } from './support/fake-gitlab.js';
import { TOKEN } from './support/fake-gitlab.js';
import { heldVariable } from './support/fake-secrets.js';
import { fakeGitLab, policy } from './support/harness.js';

const VALUE = 'the-real-value-of-the-variable';
const KEY = 'variables.SHARED@review/*';

const file = (attributes = ''): string =>
  policy(
    `version: 1\ngroups:\n  g:\n    variables: [{ key: SHARED, value_from: V, environment: "review/*"${attributes} }]\n`,
  );

/** A group of an instance that answers the probe of the paid tiers. */
async function licensed() {
  const fake = await fakeGitLab();
  const group = fake.group('g');
  fake.tokenFacts['scopes'] = ['api'];
  fake.metadata = { version: '19.7.0-ee', enterprise: true };
  const settings = { env: { KITSUFORM_HOST: fake.url, KITSUFORM_TOKEN: TOKEN, V: VALUE } };
  const run = (path: string) => apply(fake, path, ['--yes'], settings);
  return { fake, variables: fake.of(group).variables, run };
}

const neverStored = (variables: readonly { value: string }[]): void => {
  assert.ok(variables.every(({ value }) => value !== VALUE));
};

const neverSent = (fake: FakeGitLab): void => {
  assert.ok(!JSON.stringify(fake.requests.map(({ body }) => body)).includes(VALUE));
};

test('the value goes to a scoped group variable only once GitLab shows the scope', async () => {
  const { fake, variables, run } = await licensed();
  const done = await run(file(', masked: true'));
  assert.equal(done.code, 0, done.stdout);
  const [created, written] = writes(fake).map(({ body }) => body as Record<string, unknown>);
  assert.notEqual(created!['value'], VALUE);
  assert.deepEqual(written, { value: VALUE, filter: { environment_scope: 'review/*' } });
  assert.equal(variables[0]!.value, VALUE);
});

test('a dropped scope is noticed before the value is sent', async () => {
  for (const attributes of ['', ', hidden: true']) {
    const { fake, variables, run } = await licensed();
    fake.dropsScope = true;
    const done = await run(file(attributes));
    assert.deepEqual(endings(done.outcomes), [`${KEY} failed verify.mismatch`]);
    assert.match(done.outcomes[0]!.reason!, /real value was never sent.*was removed/);
    assert.equal(variables.length, 0);
    neverSent(fake);
  }
});

test('a dropped scope whose placeholder cannot be deleted is named', async () => {
  const { fake, variables, run } = await licensed();
  fake.dropsScope = true;
  fake.force = ({ method }) => (method === 'DELETE' ? { status: 403, body: {} } : undefined);
  const done = await run(file());
  assert.match(
    done.outcomes[0]!.reason!,
    /with scope "\*" holds a placeholder and no real value: remove it/,
  );
  assert.equal(variables.length, 1);
  neverSent(fake);
});

test('after a creation without an answer the value is not sent', async () => {
  const cases = [
    { drops: false, attributes: '', left: 0, reason: /with scope "review\/\*".*was removed/ },
    { drops: true, attributes: '', left: 0, reason: /with scope "\*".*was removed/ },
    { drops: false, attributes: ', hidden: true', left: 0, reason: /was removed/ },
    { drops: true, attributes: ', hidden: true', left: 1, reason: /with scope "\*".*remove it/ },
  ];
  for (const { drops, attributes, left, reason } of cases) {
    const { fake, variables, run } = await licensed();
    fake.dropsScope = drops;
    fake.lose = ({ method }) => (method === 'POST' ? { status: 502, body: {} } : undefined);
    const done = await run(file(attributes));
    assert.deepEqual(endings(done.outcomes), [`${KEY} failed gitlab.unavailable`]);
    assert.match(done.outcomes[0]!.reason!, /real value was never sent/);
    assert.match(done.outcomes[0]!.reason!, reason);
    assert.equal(variables.length, left);
    neverSent(fake);
  }
});

test('after a creation without an answer, what cannot be read is named', async () => {
  const { fake, run } = await licensed();
  let lost = false;
  fake.lose = ({ method }) => {
    if (method === 'POST') lost = true;
    return lost ? { status: 502, body: {} } : undefined;
  };
  const done = await run(file());
  assert.match(done.outcomes[0]!.reason!, /may exist holding a placeholder/);
  neverSent(fake);
});

test('a placeholder that cannot receive the value is deleted and made again', async () => {
  const { fake, variables, run } = await licensed();
  const path = file(', hidden: true');
  fake.force = ({ method }) => (method === 'PUT' ? { status: 400, body: {} } : undefined);
  const failed = await run(path);
  assert.deepEqual(endings(failed.outcomes), [`${KEY} failed gitlab.invalid`]);
  assert.match(failed.outcomes[0]!.reason!, /placeholder was removed/);
  assert.equal(variables.length, 0);

  fake.force = () => undefined;
  assert.equal((await run(path)).code, 0);
  assert.equal(variables[0]!.value, VALUE);

  variables.length = 0;
  fake.force = ({ method }) =>
    method === 'PUT' || method === 'DELETE' ? { status: 400, body: {} } : undefined;
  const kept = await run(path);
  assert.match(kept.outcomes[0]!.reason!, /may hold a placeholder.*--rotate-secrets/);
});

const probes = (fake: FakeGitLab): number =>
  fake.requests.filter(({ path }) => path.endsWith('/hooks')).length;

test('an instance that says it has no license is not asked for hooks and not written', async () => {
  const { fake, run } = await licensed();
  fake.metadata = { version: '19.7.0-ee', enterprise: true, plan: 'free' };
  const done = await run(file());
  assert.deepEqual(endings(done.outcomes), [`${KEY} blocked unavailable.setting`]);
  assert.equal(probes(fake), 0);
  assert.equal(writes(fake).length, 0);
});

test('a paid plan is not asked for hooks, and a plan GitLab does not name is', async () => {
  for (const [plan, asked] of [
    ['premium', false],
    [null, true],
  ] as const) {
    const { fake, run } = await licensed();
    fake.metadata = { version: '19.7.0-ee', enterprise: true, plan };
    assert.equal((await run(file())).code, 0);
    assert.equal(probes(fake) > 0, asked, String(plan));
  }
});

test('a placeholder is not deleted when the key has another scope too', async () => {
  const cases = [
    (fake: FakeGitLab) => {
      fake.dropsScope = true;
    },
    (fake: FakeGitLab) => {
      fake.force = ({ method }) => (method === 'PUT' ? { status: 400, body: {} } : undefined);
    },
    (fake: FakeGitLab) => {
      fake.lose = ({ method }) => (method === 'POST' ? { status: 502, body: {} } : undefined);
    },
  ];
  for (const fail of cases) {
    const { fake, variables, run } = await licensed();
    variables.push(heldVariable('SHARED', 'kept', { environment_scope: 'production' }));
    fail(fake);
    const done = await run(file());
    assert.equal(done.code, 4 + 1, done.stdout);
    assert.match(done.outcomes[0]!.reason!, /under another scope/);
    assert.equal(writes(fake).filter(({ method }) => method === 'DELETE').length, 0);
    assert.equal(variables.length, 2);
    neverStored(variables);
  }
});

test('a placeholder is not deleted when the other scopes cannot be read', async () => {
  const { fake, variables, run } = await licensed();
  fake.dropsScope = true;
  let created = false;
  fake.force = ({ method }) => {
    if (method === 'POST') created = true;
    return created && method === 'GET' ? { status: 403, body: {} } : undefined;
  };
  const done = await run(file());
  assert.match(done.outcomes[0]!.reason!, /holds a placeholder/);
  assert.equal(variables.length, 1);
});

test('an unknown edition is treated as one that may drop the scope', async () => {
  const { fake, variables, run } = await licensed();
  fake.metadata = { version: '19.7.0' };
  const blocked = await run(file());
  assert.deepEqual(endings(blocked.outcomes), [`${KEY} blocked unavailable.setting`]);

  fake.dropsScope = true;
  fake.force = ({ path }) => (path.endsWith('/hooks') ? { status: 200, body: [] } : undefined);
  const done = await run(file());
  assert.match(done.outcomes[0]!.reason!, /never sent/);
  assert.equal(variables.length, 0);
  neverSent(fake);
});

test('where the version or edition is unknown, what old versions ignore is blocked', async () => {
  const fake = await fakeGitLab();
  fake.group('g');
  fake.project('g/p');
  const path = policy(
    [
      'version: 1',
      'groups:',
      '  g:',
      '    defaults:',
      '      deploy_keys: [{ title: ci, key: "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIMxbVwv2Fx1TNr3Rk5aEiXq4ZlMHn0K8yMcD5qZ1cVb", can_push: true }]',
      '      protected_branches: [{ name: stable, push: no one, merge: maintainers, deploy_keys: [ci] }]',
      '      webhooks: [{ url: "https://example.com/h", events: [milestones] }]',
      '',
    ].join('\n'),
  );
  const blocked = async (metadata: Record<string, unknown>) => {
    fake.metadata = metadata;
    return (await plan(fake, path)).result.blocked.map(({ key }) => key.split('.')[0]).sort();
  };
  assert.deepEqual(await blocked({ enterprise: false }), ['protected_branches', 'webhooks']);
  assert.deepEqual(await blocked({ version: '18.8.0' }), ['protected_branches']);
  assert.deepEqual(await blocked({ version: '19.7.0' }), []);
});

test('a hidden variable is not created where it could be stored unmasked', async () => {
  const { fake, variables, run } = await licensed();
  const path = policy(
    'version: 1\ngroups:\n  g:\n    variables: [{ key: SHARED, value_from: V, hidden: true }]\n',
  );
  for (const version of ['17.11.0', 'unknown']) {
    fake.metadata = { version, enterprise: false };
    const done = await run(path);
    assert.deepEqual(
      endings(done.outcomes),
      ['variables.SHARED blocked unavailable.setting'],
      version,
    );
  }
  assert.equal(writes(fake).length, 0);
  variables.push(heldVariable('SHARED', VALUE, { hidden: true, masked: true }));
  assert.equal((await run(path)).code, 0);
});
