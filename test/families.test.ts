import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { loadConfig, readPolicy } from '../src/config/load.js';
import { resolvePolicy } from '../src/config/resolve.js';
import { secretsOf } from '../src/config/secrets.js';
import { createClient, createWriter } from '../src/gitlab/client.js';
import { fingerprintOf } from '../src/resources/deploy-keys/public-key.js';
import { shownUrl } from '../src/resources/webhooks/url.js';
import { apply, converges, defaults, endings, plan, world, writes } from './support/apply-world.js';
import { TOKEN } from './support/fake-gitlab.js';
import type { FakeGitLab } from './support/fake-gitlab.js';
import { heldHook, heldVariable } from './support/fake-secrets.js';
import { directory, fakeGitLab, policy, run, runJson } from './support/harness.js';
import { publicKey } from './support/keys.js';

const environment = (fake: FakeGitLab, values: Record<string, string> = {}) => ({
  env: { KITSUFORM_HOST: fake.url, KITSUFORM_TOKEN: TOKEN, ...values },
});

const planWith = async (fake: FakeGitLab, file: string, values: Record<string, string>) => {
  const done = await runJson(['plan', '--config', file], fake, environment(fake, values));
  const result = done.document.groups[0]?.result;
  assert.ok(result && 'changes' in result, done.stdout);
  return { ...done, result };
};

const applyWith = (
  fake: FakeGitLab,
  file: string,
  values: Record<string, string>,
  options = ['--yes', '--allow-destructive'],
) => apply(fake, file, options, environment(fake, values));

function refusal(text: string): string {
  try {
    loadConfig(policy(text));
  } catch (error) {
    return (error as Error).message;
  }
  assert.fail('the policy was accepted');
}

test('the file refuses what would put a secret in it, without repeating it', () => {
  const message = refusal(`version: 1
groups:
  g:
    webhooks:
      - { url: "https://user:SeCrEtPass@example.com/", token: SeCrEtToken }
    defaults:
      variables:
        - { key: A, value: SeCrEtValue }
        - { key: B, value_from: kitsuform_token }
        - { key: C, value_from: GITLAB_TOKEN }
        - { key: D, state: absent, masked: true }
        - { key: E, hidden: true, masked: false }
        - { key: F }
        - { key: F, environment: "*" }
        - { key: F, environment: production }
      deploy_keys:
        - { title: a, key: "-----BEGIN OPENSSH PRIVATE KEY-----\\nSeCrEtKey" }
        - { title: b, key: "${publicKey(2)}" }
        - { title: c, key: "${publicKey(2, 'other comment')}" }
      webhooks:
        - { url: "ftp://example.com" }
        - { url: "https://example.com/x", events: [push, nope] }
`);
  assert.ok(!message.includes('SeCrEt'), message);
  for (const expected of [
    /must not hold "value": .* "value_from"/,
    /must not hold "token": .* "token_from"/,
    /value_from" must be the name of an environment variable other than/,
    /is "state: absent", so it takes only "key" and "environment"/,
    /is hidden, so it is masked/,
    /declares "F" twice for the environment "\*"/,
    /never write a private key/i,
    /lists one key twice/,
    /events" must be a list of: push/,
    /url" must be an http or https URL/,
  ]) {
    assert.match(message, expected);
  }
  assert.equal(message.match(/twice for the environment/g)?.length, 1);
});

test('a fingerprint is what ssh-keygen says, and only of a public key', () => {
  assert.match(fingerprintOf(publicKey(1)) ?? '', /^SHA256:[A-Za-z0-9+/]{43}$/);
  assert.equal(fingerprintOf(publicKey(1, 'x')), fingerprintOf(publicKey(1, 'y z')));
  assert.notEqual(fingerprintOf(publicKey(1)), fingerprintOf(publicKey(2)));
  assert.equal(fingerprintOf('ssh-rsa AAAAC3NzaC1lZDI1NTE5'), undefined);
  assert.equal(fingerprintOf('not a key'), undefined);
});

test('a shown URL keeps ordinary words and hides the rest', () => {
  const cases = [
    ['https://ci.example.com/hook', 'https://ci.example.com/hook'],
    [
      'https://ci.example.com:8443/api/v4/notify-me/',
      'https://ci.example.com:8443/api/v4/notify-me/',
    ],
    ['https://h.example/services/T00/B00/a1b2c3', 'https://h.example/services/.../.../...'],
    ['https://h.example/x?token=1#y', 'https://h.example/x?...#...'],
  ];
  for (const [url = '', shown] of cases) assert.equal(shownUrl(url), shown);
});

const VARIABLES = `variables:
  - { key: TOKEN, value_from: SOURCE, masked: true, protected: true }
  - { key: CONFIG, environment: production, value_from: FILE, type: file, description: Settings }
  - { key: OLD, state: absent }
`;
const VALUES = { SOURCE: 'value-0123456789', FILE: 'one\ntwo\n' };

test('variables are created, compared without showing them, and removed', async () => {
  const { fake, project, state } = await world();
  state.variables.push(heldVariable('OLD', 'gone'), heldVariable('KEEP', 'kept'));
  const file = defaults(VARIABLES);
  const { result } = await planWith(fake, file, VALUES);
  assert.deepEqual(
    result.changes.map(({ key, action, risk }) => [key, action, risk]),
    [
      ['variables.TOKEN', 'create', 'normal'],
      ['variables.CONFIG@production', 'create', 'normal'],
      ['variables.OLD', 'delete', 'destructive'],
    ],
  );
  assert.equal((await applyWith(fake, file, VALUES)).code, 0);
  assert.deepEqual(
    state.variables.map(({ key, value }) => [key, value]),
    [
      ['KEEP', 'kept'],
      ['TOKEN', VALUES.SOURCE],
      ['CONFIG', VALUES.FILE],
    ],
  );
  assert.equal((await planWith(fake, file, VALUES)).code, 0);
  assert.equal(fake.membersOf(project).length, 0);
});

test('another value is destructive, and taking off a protection is sensitive', async () => {
  const { fake, state } = await world();
  state.variables.push(
    heldVariable('TOKEN', 'old-value-0123', { masked: true, protected: true }),
    heldVariable('PLAIN', 'same', { protected: true }),
  );
  const file = defaults(`variables:
  - { key: TOKEN, value_from: SOURCE }
  - { key: PLAIN, value_from: SAME, protected: false }
`);
  const values = { ...VALUES, SAME: 'same' };
  const { result } = await planWith(fake, file, values);
  assert.deepEqual(
    result.changes.map(({ key, risk, to }) => [key, risk, (to as { value?: string }).value]),
    [
      ['variables.TOKEN', 'destructive', 'differs'],
      ['variables.PLAIN', 'sensitive', undefined],
    ],
  );
  const refused = await applyWith(fake, file, values, ['--yes']);
  assert.equal(refused.code, 4);
  assert.equal(writes(fake).length, 0);
  assert.equal((await applyWith(fake, file, values)).code, 0);
  assert.equal(state.variables[0]?.value, VALUES.SOURCE);
  assert.equal(state.variables[0]?.masked, true);
});

test('a hidden value is written when it is created or rotated', async () => {
  const { fake, state } = await world();
  const file = defaults(`variables:
  - { key: H, value_from: SOURCE, hidden: true }
`);
  const first = await applyWith(fake, file, VALUES);
  assert.equal(first.code, 0, first.stdout);
  assert.deepEqual([state.variables[0]?.hidden, state.variables[0]?.masked], [true, true]);
  const other = { SOURCE: 'another-value-123' };
  assert.equal((await planWith(fake, file, other)).code, 0);

  const rotated = await applyWith(fake, file, other, [
    '--yes',
    '--allow-destructive',
    '--rotate-secrets',
  ]);
  assert.equal(rotated.code, 0, rotated.stdout);
  assert.equal(state.variables[0]?.value, other.SOURCE);
  const change = writes(fake).at(-1)?.body as Record<string, unknown>;
  assert.equal(change['value'], other.SOURCE);
});

test('a rotation whose answer is lost is not said to have happened', async () => {
  const { fake, state } = await world();
  state.variables.push(heldVariable('H', 'old-value-0123', { hidden: true, masked: true }));
  fake.lose = ({ method }) => (method === 'PUT' ? { status: 502, body: {} } : undefined);
  const file = defaults('variables:\n  - { key: H, value_from: SOURCE }\n');
  const done = await applyWith(fake, file, VALUES, [
    '--yes',
    '--allow-destructive',
    '--rotate-secrets',
  ]);
  assert.deepEqual(endings(done.outcomes), ['variables.H failed gitlab.unavailable']);
  assert.match(done.outcomes[0]?.reason ?? '', /cannot be read back/);
});

test('what cannot be written is blocked with its reason', async () => {
  const { fake, state } = await world();
  state.variables.push(
    heldVariable('VISIBLE', 'value-0123456789'),
    heldVariable('SHORT', 'short'),
    heldVariable('LATE', 'x', { environment_scope: 'production' }),
  );
  const file = defaults(`variables:
  - { key: VISIBLE, hidden: true }
  - { key: SHORT, masked: true }
  - { key: NEW }
  - { key: UNSET, value_from: NOWHERE }
  - { key: SPACES, value_from: SPACED, masked: true }
  - { key: DOLLAR, value_from: MONEY, masked: true }
  - { key: EMPTY, value_from: NOWHERE, allow_empty: true }
  - { key: LATE, value_from: MONEY }
`);
  const values = { SPACED: 'with some spaces', MONEY: 'abc$defghij' };
  const { result, code } = await planWith(fake, file, values);
  assert.equal(code, 4);
  assert.deepEqual(
    result.blocked.map(({ key, code: why }) => [key, why]),
    [
      ['variables.VISIBLE', 'conflict.hidden'],
      ['variables.SHORT', 'conflict.masked'],
      ['variables.NEW', 'missing.value'],
      ['variables.UNSET', 'missing.value'],
      ['variables.SPACES', 'conflict.masked'],
      ['variables.DOLLAR', 'conflict.masked'],
    ],
  );
  assert.deepEqual(
    result.changes.map(({ key, risk }) => [key, risk]),
    [
      ['variables.EMPTY', 'normal'],
      ['variables.LATE', 'sensitive'],
    ],
  );
});

test('group variables and a saved plan with rotation', async () => {
  const { fake, state } = await world();
  const file = policy(`version: 1
groups:
  g:
    variables:
      - { key: SHARED, value_from: SOURCE }
    defaults:
      variables:
        - { key: H, value_from: SOURCE, hidden: true }
`);
  state.variables.push(heldVariable('H', 'old-value-0123', { hidden: true, masked: true }));
  const out = join(directory(), 'plan.json');
  const settings = environment(fake, VALUES);
  await run(['plan', '--config', file, '--rotate-secrets', '--out', out], fake, settings);
  const saved = JSON.parse(readFileSync(out, 'utf8')) as { selectors: Record<string, unknown> };
  assert.equal(saved.selectors['rotateSecrets'], true);
  const refused = await run(
    ['apply', '--config', file, '--plan', out, '--rotate-secrets'],
    fake,
    settings,
  );
  assert.equal(refused.code, 2);
  const done = await applyWith(fake, file, VALUES, ['--plan', out, '--yes', '--allow-destructive']);
  assert.deepEqual(endings(done.outcomes), ['variables.H applied', 'variables.SHARED applied']);
});

test('a plan holding a value from the environment is not saved', async () => {
  const { fake } = await world();
  const file = defaults('variables:\n  - { key: A, value_from: SOURCE, description: marker }\n');
  const out = join(directory(), 'plan.json');
  const settings = environment(fake, { SOURCE: 'marker' });
  const done = await run(['plan', '--config', file, '--out', out], fake, settings);
  assert.equal(done.code, 2);
  assert.match(done.stderr, /value read from the environment/);
  const [group] = readPolicy(file).groups;
  assert.ok(group);
  assert.deepEqual(secretsOf(resolvePolicy(group, 'p'), settings.env), {
    values: ['marker'],
    short: ['SOURCE'],
  });
});

const PATH = 'https://hooks.example.com/services/Zx81Secret';
const HOOKS = `webhooks:
  - url: ${PATH}
    events: [push, merge_requests]
    token_from: HOOK
  - { url: "http://plain.example.com/x" }
  - { url: "https://old.example.com/x", state: absent }
`;

test('webhooks are created, edited in place and removed', async () => {
  const { fake, state } = await world();
  state.hooks.push(heldHook('https://old.example.com/x'), heldHook('https://other.example.com'));
  const file = defaults(HOOKS);
  const values = { HOOK: 'hook-token' };
  const { result } = await planWith(fake, file, values);
  assert.deepEqual(
    result.changes.map(({ key, action, risk }) => [key, action, risk]),
    [
      ['webhooks.https://hooks.example.com/services/...', 'create', 'sensitive'],
      ['webhooks.http://plain.example.com/x', 'create', 'sensitive'],
      ['webhooks.https://old.example.com/x', 'delete', 'destructive'],
    ],
  );
  assert.equal((await applyWith(fake, file, values)).code, 0);
  assert.equal(state.hooks.length, 3);
  assert.equal(state.hooks[1]?.token, 'hook-token');
  assert.equal(state.hooks[1]?.['tag_push_events'], false);
  assert.equal((await planWith(fake, file, values)).code, 0);

  Object.assign(state.hooks[1] ?? {}, { push_events: false, note_events: true });
  const edited = await applyWith(fake, file, {});
  assert.equal(edited.code, 0, edited.stdout);
  assert.equal(state.hooks[1]?.['push_events'], true);
  assert.equal(state.hooks[1]?.['note_events'], false);
});

test('webhooks that look alike are told apart, and repeated ones are blocked', async () => {
  const { fake, state } = await world();
  const [one, two] = ['https://h.example/A1', 'https://h.example/B2'];
  state.hooks.push(heldHook(one, { push_events: false }), heldHook(two, { push_events: false }));
  state.hooks.push(heldHook('https://h.example/twice'), heldHook('https://h.example/twice'));
  const file = defaults(`webhooks:
  - { url: "${one}", events: [push] }
  - { url: "${two}", events: [push] }
  - { url: "https://h.example/twice" }
  - { url: "https://h.example/declared" }
  - { url: "https://h.example/declared" }
`);
  const { result } = await plan(fake, file);
  const ids = state.hooks.map((hook) => hook.id);
  assert.deepEqual(
    result.changes.map(({ key, subjectId }) => [key, subjectId]),
    [
      [`webhooks.https://h.example/... (hook ${ids[0]})`, ids[0]],
      [`webhooks.https://h.example/... (hook ${ids[1]})`, ids[1]],
    ],
  );
  assert.deepEqual(
    result.blocked.map(({ code }) => code),
    ['conflict.duplicate', 'conflict.duplicate'],
  );
});

test('a group of an instance without group webhooks blocks them', async () => {
  const { fake } = await world();
  const file = policy(
    'version: 1\ngroups:\n  g:\n    webhooks:\n      - { url: "https://h.example/x" }\n',
  );
  const { result, code } = await plan(fake, file);
  assert.equal(code, 4);
  assert.deepEqual(
    result.blocked.map(({ code: why }) => why),
    ['unavailable.setting'],
  );
});

test('a write that has to wait says so', async () => {
  const fake = await fakeGitLab();
  let calls = 0;
  fake.force = () =>
    calls++ === 0 ? { status: 429, headers: { 'retry-after': '60' } } : undefined;
  const said: string[] = [];
  const writer = createWriter({
    address: { base: fake.url },
    token: TOKEN,
    sleep: async () => {},
    waiting: (message) => said.push(message),
  });
  await assert.rejects(writer.post('/projects/1/hooks', {}));
  assert.deepEqual(said, [
    'GitLab is limiting requests. Waiting 60 seconds to send POST /projects/1/hooks again.',
  ]);
});

test('what GitLab says about a secret is never quoted', async () => {
  const fake = await fakeGitLab();
  fake.force = () => ({ status: 400, body: { message: 'SeCrEt has already been taken' } });
  const reader = createClient({ address: { base: fake.url }, token: TOKEN });
  await assert.rejects(reader.get('/groups/1/variables'), (error: Error) => {
    assert.ok(!error.message.includes('SeCrEt'));
    return /already been taken/.test(error.message);
  });
  await assert.rejects(reader.get('/projects/1/labels'), /SeCrEt/);
});

const KEYS = (lines: string) => `deploy_keys:
${lines}
protected_branches:
  - { name: main, push: no one, merge: maintainers, deploy_keys: [ci] }
`;

test('a deploy key and the branch rule that names it are made in one run', async () => {
  const { fake, state } = await world();
  const file = defaults(KEYS(`  - { title: ci, key: "${publicKey(1)}", can_push: true }`));
  const { result } = await plan(fake, file);
  assert.deepEqual(
    result.changes.map(({ key, risk }) => [key.slice(0, 17), risk]),
    [
      ['deploy_keys.SHA25', 'sensitive'],
      ['protected_branche', 'normal'],
    ],
  );
  await converges(fake, file);
  assert.equal(state.branches[0]?.push_access_levels.at(-1)?.deploy_key_id, state.keys[0]?.id);
});

test('a replaced deploy key leaves nothing to do', async () => {
  const { fake, state } = await world();
  await converges(
    fake,
    defaults(KEYS(`  - { title: ci, key: "${publicKey(1)}", can_push: true }`)),
  );
  const file = defaults(
    KEYS(`  - { title: ci, key: "${publicKey(2)}", can_push: true }
  - { key: "${publicKey(1)}", state: absent }`),
  );
  await converges(fake, file, ['--yes', '--allow-destructive']);
  assert.equal(state.keys.length, 1);
  assert.equal(state.branches[0]?.push_access_levels.at(-1)?.deploy_key_id, state.keys[0]?.id);
});

test('a deploy key a rule still names is not removed', async () => {
  const { fake, state } = await world();
  await converges(
    fake,
    defaults(KEYS(`  - { title: ci, key: "${publicKey(1)}", can_push: true }`)),
  );
  const file = defaults(KEYS(`  - { key: "${publicKey(1)}", state: absent }`));
  const done = await apply(fake, file, ['--yes', '--allow-destructive']);
  assert.equal(done.code, 4);
  assert.equal(state.keys.length, 1);
});

test('a title is never changed, and a key GitLab already holds is explained', async () => {
  const { fake, state } = await world();
  state.keys.push({ id: 1, title: 'theirs', can_push: true, key: publicKey(1) });
  const file = defaults(
    `deploy_keys:\n  - { title: mine, key: "${publicKey(1)}", can_push: false }\n`,
  );
  const done = await apply(fake, file);
  assert.equal(done.code, 4);
  assert.equal(state.keys[0]?.title, 'theirs');
  assert.equal(state.keys[0]?.can_push, false);
  assert.ok(done.outcomes.some(({ code }) => code === 'conflict.shared-title'));

  state.keys.length = 0;
  fake.force = ({ method }) =>
    method === 'POST'
      ? { status: 400, body: { message: { fingerprint_sha256: ['has already been taken'] } } }
      : undefined;
  const taken = await apply(fake, file);
  assert.match(taken.outcomes[0]?.reason ?? '', /with another comment/);
});

test('inspect config shows no more of a webhook URL, and init leaves the families out', async () => {
  const { fake, state } = await world();
  state.hooks.push(heldHook(PATH));
  state.variables.push(heldVariable('A', 'value-0123456789'));
  const file = defaults(HOOKS);
  const shown = await run(['inspect', 'config', '--project', 'g/p', '--config', file], fake);
  assert.ok(shown.stdout.includes('"url":"https://hooks.example.com/services/..."'), shown.stdout);
  assert.ok(!shown.stdout.includes('Zx81'));
  const written = await run(['init', '--group', 'g'], fake);
  assert.match(written.stdout, /deploy keys and anything else/);
  assert.ok(!/variables:|webhooks:|value-0123/.test(written.stdout));
});
