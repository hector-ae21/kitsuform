import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { createClient } from '../src/gitlab/client.js';
import { redact, printable } from '../src/report/format.js';
import { apply, defaults, endings, world, writes } from './support/apply-world.js';
import { TOKEN } from './support/fake-gitlab.js';
import type { FakeGitLab } from './support/fake-gitlab.js';
import { branch } from './support/fake-resources.js';
import { heldHook, heldVariable } from './support/fake-secrets.js';
import { directory, fakeGitLab, policy, run, runJson } from './support/harness.js';
import { publicKey } from './support/keys.js';

const environment = (fake: FakeGitLab, values: Record<string, string> = {}) => ({
  env: { KITSUFORM_HOST: fake.url, KITSUFORM_TOKEN: TOKEN, ...values },
});

async function planned(
  fake: FakeGitLab,
  file: string,
  values: Record<string, string> = {},
  options: string[] = [],
) {
  const argv = ['plan', '--config', file, ...options];
  const done = await runJson(argv, fake, environment(fake, values));
  const result = done.document.groups[0]?.result;
  assert.ok(result && 'changes' in result, done.stdout);
  return { ...done, result };
}

test('a plan without the secrets compares what it can and says how much it could not', async () => {
  const { fake, state } = await world();
  state.variables.push(
    heldVariable('SAME', 'kept-value-123'),
    heldVariable('EDITED', 'kept-value-123'),
  );
  state.hooks.push(heldHook('https://h.example/x', { token: 'held' }));
  const file = defaults(`variables:
  - { key: SAME, value_from: ABSENT, masked: false }
  - { key: EDITED, value_from: ABSENT, protected: true }
  - { key: NEW, value_from: ABSENT, masked: true }
webhooks:
  - { url: "https://h.example/x", token_from: ABSENT }
  - { url: "https://h.example/y", token_from: ABSENT }
`);
  const flag = ['--allow-missing-values'];
  const done = await planned(fake, file, {}, ['--rotate-secrets', ...flag]);
  assert.deepEqual(
    done.result.changes.map(({ key, to }) => {
      const { value, token, value_from, token_from } = to as Record<string, unknown>;
      return [key, value ?? token, value_from ?? token_from];
    }),
    [
      ['variables.EDITED', 'not compared', 'ABSENT'],
      ['variables.NEW', 'not compared', 'ABSENT'],
      ['webhooks.https://h.example/y', 'not compared', 'ABSENT'],
    ],
  );
  assert.equal(done.result.blocked.length, 0);
  assert.match(done.stderr, /5 value\(s\) were not compared/);

  const strict = await planned(fake, file);
  assert.equal(strict.result.blocked.length, 4);
  const out = join(directory(), 'plan.json');
  assert.equal((await run(['plan', '--config', file, ...flag, '--out', out], fake)).code, 2);
  assert.equal((await run(['apply', '--config', file, ...flag], fake)).code, 2);
});

test('a rule that holds what a plan cannot show is not removed', async () => {
  const { fake, state } = await world();
  const held = branch('main', 40, 40);
  held.push_access_levels.push({ access_level: 40, user_id: 9 });
  state.branches.push(held);
  state.tags.push({
    name: 'v*',
    create_access_levels: [{ access_level: 40, deploy_key_id: 3 }],
  });
  const file = defaults(`protected_branches:
  - { name: main, state: absent }
protected_tags:
  - { name: "v*", state: absent }
`);
  const done = await apply(fake, file);
  assert.deepEqual(endings(done.outcomes), [
    'protected_branches.main blocked conflict.access-levels',
    'protected_tags.v* blocked conflict.access-levels',
  ]);
  assert.match(done.outcomes[0]?.reason ?? '', /by hand/);
  assert.equal(writes(fake).length, 0);
});

test('a variable name that may be a secret is repeated nowhere', async () => {
  const { fake } = await world();
  const name = 'sEcReTpAsTeDhErE';
  const file = defaults(`webhooks:
  - { url: "https://h.example/x", token_from: ${name} }
variables:
  - { key: A, value_from: ${name} }
`);
  const out = join(directory(), 'plan.json');
  const texts = [
    await run(['plan', '--config', file], fake),
    await run(['plan', '--config', file, '--format', 'json'], fake),
    await run(['plan', '--config', file, '--out', out], fake),
    await run(['inspect', 'config', '--project', 'g/p', '--config', file], fake),
  ].map(({ stdout, stderr }) => stdout + stderr);
  texts.push(readFileSync(out, 'utf8'));
  for (const text of texts) assert.ok(!text.includes(name), text);
  assert.ok(texts[1]?.includes('"token_from": "not shown"'), texts[1]);
});

test('secrets that overlap, or are escaped twice, leave nothing behind', () => {
  const token = 'glpat-abcdefghijkl';
  assert.equal(redact(`x${token}y`, [token, 'defg']), 'x[redacted]y');
  assert.equal(redact(`before-${token}-after`, [token, `-${token}-`]), 'before[redacted]after');
  assert.equal(redact('abcdefghi', ['abcdef', 'defghi']), '[redacted]');
  const secret = 'q"q\u202eq\nq';
  for (const form of [printable(JSON.stringify(secret)), JSON.stringify(printable(secret))]) {
    assert.ok(!redact(form, [secret]).includes('q'), form);
  }
});

test('an error is cleaned before it is cut', async () => {
  const fake = await fakeGitLab();
  const secret = 'SeCrEt-across-the-cut-0123456789';
  fake.force = () => ({ status: 400, body: { message: `${'.'.repeat(190)}${secret}` } });
  const reader = createClient({ address: { base: fake.url }, token: TOKEN, secrets: [secret] });
  await assert.rejects(reader.get('/projects/1/labels'), (error: Error) => {
    assert.ok(!error.message.includes('SeCrEt'), error.message);
    return error.message.includes('[redacted]');
  });
});

test('a secret that is a word of Kitsuform does not change what a program reads', async () => {
  const { fake, state } = await world();
  state.variables.push(heldVariable('destructive', 'old-value-0123'));
  const file = defaults('variables:\n  - { key: destructive, value_from: WORD }\n');
  const done = await planned(fake, file, { WORD: 'destructive' });
  const [change] = done.result.changes;
  assert.equal(change?.risk, 'destructive');
  assert.equal(change?.action, 'update');
  assert.equal(change?.id, 'g/p#variables.[redacted]');
  assert.equal(change?.key, 'variables.[redacted]');
  const text = await run(
    ['plan', '--config', file],
    fake,
    environment(fake, { WORD: 'destructive' }),
  );
  assert.ok(text.stdout.includes('[destructive]'), text.stdout);
});

test('a short value is redacted and said to be too short', async () => {
  const { fake } = await world();
  const file = defaults('variables:\n  - { key: A, value_from: PIN }\n');
  const done = await planned(fake, file, { PIN: '9z9z9' });
  assert.match(done.stderr, /"PIN" is shorter than 8 characters/);
  assert.ok(!done.stderr.includes('9z9z9'));
});

test('a deploy key swapped for another with the same title is not written', async () => {
  const { fake, state } = await world();
  state.keys.push({ id: 1, title: 'ci', can_push: true, key: publicKey(1) });
  state.branches.push(branch('main', 0, 40));
  const file = defaults('protected_branches:\n  - { name: main, deploy_keys: [ci] }\n');
  const done = await apply(fake, file, [], {
    ask: async () => {
      state.keys.splice(0, 1, { id: 2, title: 'ci', can_push: true, key: publicKey(2) });
      return 'y';
    },
  });
  assert.deepEqual(endings(done.outcomes), ['protected_branches.main blocked conflict.changed']);
  assert.equal(writes(fake).length, 0);
});

test('a webhook whose token GitLab does not speak of is only written when rotating', async () => {
  const { fake, state } = await world();
  state.hooks.push(heldHook('https://h.example/x'));
  fake.lose = ({ method, path }) =>
    method === 'GET' && path.endsWith('/hooks')
      ? {
          status: 200,
          body: state.hooks.map(({ token: _, ...hook }) => ({ ...hook })),
        }
      : undefined;
  const file = defaults('webhooks:\n  - { url: "https://h.example/x", token_from: HOOK }\n');
  const values = { HOOK: 'hook-token-value' };
  assert.equal((await planned(fake, file, values)).result.changes.length, 0);
  const rotated = await planned(fake, file, values, ['--rotate-secrets']);
  const [change] = rotated.result.changes;
  assert.equal(change?.risk, 'destructive');
  assert.equal((change?.from as { token_present: unknown }).token_present, 'unknown');
});

test('the first token of a webhook is sensitive', async () => {
  const { fake, state } = await world();
  state.hooks.push(heldHook('https://h.example/x'));
  const file = defaults('webhooks:\n  - { url: "https://h.example/x", token_from: HOOK }\n');
  const done = await planned(fake, file, { HOOK: 'hook-token-value' });
  assert.equal(done.result.changes[0]?.risk, 'sensitive');
});

test('a policy that does not load never shows the token', async () => {
  const file = policy(`version: 1
groups:
  g:
    defaults:
      labels:
        - { name: ${TOKEN}, color: red }
        - { name: ${TOKEN}, color: red }
      "${TOKEN}": 1
`);
  for (const format of ['text', 'json']) {
    const done = await run(['config', 'validate', '--config', file, '--format', format]);
    assert.equal(done.code, 2);
    const written = await run(['plan', '--config', file, '--format', format], undefined, {
      env: { KITSUFORM_TOKEN: TOKEN },
    });
    const text = written.stdout + written.stderr;
    assert.ok(text.includes('[redacted]'), text);
    assert.ok(!text.includes(TOKEN), text);
  }
});
