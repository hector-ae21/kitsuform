import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { loadConfig, planGroups } from '../src/index.js';
import { secretsOf } from '../src/config/secrets.js';
import { redact } from '../src/report/format.js';
import type { ResolvedPolicy } from '../src/types/index.js';
import { apply, defaults, endings, world, writes } from './support/apply-world.js';
import { TOKEN } from './support/fake-gitlab.js';
import type { FakeGitLab } from './support/fake-gitlab.js';
import { heldHook } from './support/fake-secrets.js';
import { directory, policy, run, runJson } from './support/harness.js';

const HOOK = 'https://chat.example.com/services/T0ken9x8y7';
const OTHER = 'https://chat.example.com/services/N3wer1a2b3';

const settings = (fake: FakeGitLab, values: Record<string, string> = {}) => ({
  env: { KITSUFORM_HOST: fake.url, KITSUFORM_TOKEN: TOKEN, ...values },
});

async function planned(
  fake: FakeGitLab,
  file: string,
  values: Record<string, string> = {},
  options: string[] = [],
) {
  const argv = ['plan', '--config', file, ...options];
  const done = await runJson(argv, fake, settings(fake, values));
  const result = done.document.groups[0]?.result;
  assert.ok(result && 'changes' in result, done.stdout);
  return { ...done, result };
}

const FROM = (extra = '') => defaults(`webhooks:\n  - { url_from: CHAT_HOOK${extra} }\n`);

test('a webhook has exactly one of url and url_from', async () => {
  const validated = async (entry: string) => {
    const file = defaults(`webhooks:\n  - ${entry}\n`);
    const done = await run(['config', 'validate', '--config', file]);
    return { code: done.code, text: done.stdout + done.stderr };
  };
  for (const [entry, message] of [
    [`{ url: "${HOOK}", url_from: CHAT_HOOK }`, /takes only one of "url" and "url_from"/],
    ['{ events: [push] }', /needs "url" or "url_from"/],
    ['{ url_from: CHAT_HOOK, state: absent, events: [push] }', /only "url" or "url_from"/],
    ['{ url_from: GITLAB_TOKEN }', /url_from" must be the name of an environment variable/],
    [`{ url_from: "${HOOK}" }`, /url_from" must be the name of an environment variable/],
  ] as const) {
    const done = await validated(entry);
    assert.equal(done.code, 2, entry);
    assert.match(done.text, message);
    assert.ok(!done.text.includes('T0ken'), done.text);
  }
  assert.equal((await validated('{ url_from: CHAT_HOOK, state: absent }')).code, 0);
});

test('a webhook from url_from is created, left alone, updated and removed', async () => {
  const { fake, state } = await world();
  const values = settings(fake, { CHAT_HOOK: HOOK });
  const file = FROM(', events: [push]');

  const created = await planned(fake, file, { CHAT_HOOK: HOOK });
  const [change] = created.result.changes;
  assert.equal(change?.key, 'webhooks.CHAT_HOOK');
  assert.equal(change?.action, 'create');
  assert.deepEqual(change?.to, {
    url_from: 'CHAT_HOOK',
    events: ['push'],
    branch_filter: '',
    ssl_verification: true,
  });
  assert.match(change?.note ?? '', /when the value of CHAT_HOOK changes/);

  assert.equal((await apply(fake, file, ['--yes'], values)).code, 0);
  assert.equal(state.hooks[0]?.url, HOOK);
  assert.equal((await planned(fake, file, { CHAT_HOOK: HOOK })).code, 0);

  const edited = await planned(fake, FROM(', events: [push, issues]'), { CHAT_HOOK: HOOK });
  assert.equal(edited.result.changes[0]?.action, 'update');
  assert.equal(edited.result.changes[0]?.subjectId, state.hooks[0]?.id);
  assert.equal(
    (edited.result.changes[0]?.from as Record<string, unknown>)['url_from'],
    'CHAT_HOOK',
  );

  const removal = FROM(', state: absent');
  const done = await apply(fake, removal, ['--yes', '--allow-destructive'], values);
  assert.deepEqual(endings(done.outcomes), ['webhooks.CHAT_HOOK applied']);
  assert.equal(state.hooks.length, 0);
});

test('a new value makes a new webhook and leaves the former one', async () => {
  const { fake, state } = await world();
  state.hooks.push(heldHook(HOOK));
  const file = FROM();
  const done = await planned(fake, file, { CHAT_HOOK: OTHER });
  assert.deepEqual(
    done.result.changes.map(({ action }) => action),
    ['create'],
  );
  await apply(fake, file, ['--yes'], settings(fake, { CHAT_HOOK: OTHER }));
  assert.deepEqual(
    state.hooks.map(({ url }) => url),
    [HOOK, OTHER],
  );
});

for (const [label, values] of [
  ['absent', {}],
  ['empty', { CHAT_HOOK: '' }],
  ['not a URL', { CHAT_HOOK: 'S3cretButNotAnAddress' }],
  ['a URL with a user', { CHAT_HOOK: 'https://user:S3cretPass@chat.example.com/x' }],
  ['followed by a line end', { CHAT_HOOK: `${HOOK}\n` }],
] as [string, Record<string, string>][]) {
  test(`a url_from whose value is ${label} blocks the webhook`, async () => {
    const { fake, state } = await world();
    state.hooks.push(heldHook(HOOK));
    for (const extra of ['', ', state: absent']) {
      const done = await planned(fake, FROM(extra), values);
      assert.equal(done.code, 4);
      const [entry] = done.result.blocked;
      assert.equal(entry?.code, 'missing.value');
      assert.equal(entry?.key, 'webhooks.CHAT_HOOK');
      assert.match(entry?.reason ?? '', /"CHAT_HOOK" that "url_from" names/);
      assert.ok(!/S3cret|T0ken/.test(done.stdout + done.stderr), done.stdout);
      assert.equal(done.result.changes.length, 0);
    }
    assert.equal(writes(fake).length, 0);
  });
}

test('allowing missing values counts an absent url_from and blocks an empty one', async () => {
  const { fake } = await world();
  const flag = ['--allow-missing-values'];
  const absent = await planned(fake, FROM(', token_from: HOOK_TOKEN'), {}, flag);
  assert.equal(absent.code, 0, absent.stdout);
  assert.equal(absent.result.changes.length + absent.result.blocked.length, 0);
  assert.match(absent.stderr, /1 value\(s\) were not compared/);
  assert.match(absent.stderr, /Warning \[webhooks\.not-compared\]/);

  const empty = await planned(fake, FROM(), { CHAT_HOOK: '' }, flag);
  assert.equal(empty.result.blocked[0]?.code, 'missing.value');
});

test('each webhook left out of a plan is warned about, without its address', async () => {
  const { fake } = await world();
  const file = defaults(`webhooks:
  - { url_from: CHAT_HOOK, events: [pipelines], ssl_verification: false }
  - { url_from: CHAT_HOOK, state: absent }
  - { url_from: one }
  - { url_from: two }
`);
  const done = await planned(fake, file, {}, ['--allow-missing-values']);
  const messages = done.document.warnings
    .filter(({ code }) => code === 'webhooks.not-compared')
    .map(({ message }) => message);
  const because = 'was not compared, because the variable that "url_from" names is absent.';
  const unsaid = 'State: present. Events: not declared. ssl_verification: not declared.';
  assert.deepEqual(messages, [
    `The webhook webhooks.CHAT_HOOK of "g/p" ${because} State: present. Events: pipelines. ssl_verification: false.`,
    `The webhook webhooks.CHAT_HOOK of "g/p" ${because} State: absent. Events: not declared. ssl_verification: not declared.`,
    `The webhook webhooks.not shown (new 1) of "g/p" ${because} ${unsaid}`,
    `The webhook webhooks.not shown (new 2) of "g/p" ${because} ${unsaid}`,
  ]);
  assert.match(done.stderr, /3 value\(s\) were not compared/);
});

test('a webhook over http is sensitive however the scheme is written', async () => {
  const { fake, state } = await world();
  const address = 'HTTP://chat.example.com/services/T0ken9x8y7';
  state.hooks.push({ ...heldHook(address), push_events: true, issues_events: true });
  const clear = 'The address is sent over http, unencrypted.';

  const written = defaults(`webhooks:\n  - { url: "${address}", events: [push] }\n`);
  const [open] = (await planned(fake, written)).result.changes;
  assert.equal(open?.risk, 'sensitive');
  assert.equal(open?.note, undefined);

  const file = FROM(', events: [push]');
  const [hidden] = (await planned(fake, file, { CHAT_HOOK: address })).result.changes;
  assert.equal(hidden?.risk, 'sensitive');
  assert.equal(hidden?.note, clear);

  state.hooks.length = 0;
  const [created] = (await planned(fake, file, { CHAT_HOOK: address })).result.changes;
  assert.ok(created?.note?.endsWith(clear), created?.note);
});

test('a name that every object inherits is an absent variable', async () => {
  const { fake } = await world();
  const file = defaults(`webhooks:
  - { url_from: constructor, token_from: toString }
variables:
  - { key: TOKEN, value_from: valueOf }
`);
  const blocked = await planned(fake, file);
  assert.deepEqual(
    blocked.result.blocked.map(({ code }) => code),
    ['missing.value', 'missing.value'],
  );
  const allowed = await planned(fake, file, {}, ['--allow-missing-values']);
  assert.ok(allowed.result.blocked.length === 0, allowed.stdout);
  assert.match(allowed.stderr, /webhooks\.not-compared/);
});

test('a create in a saved plan uses the value the variable has when it is applied', async () => {
  const { fake, state } = await world();
  const file = FROM(', events: [push]');
  const out = join(directory(), 'plan.json');
  await run(['plan', '--config', file, '--out', out], fake, settings(fake, { CHAT_HOOK: HOOK }));
  const applied = await run(
    ['apply', '--config', file, '--plan', out, '--yes'],
    fake,
    settings(fake, { CHAT_HOOK: OTHER }),
  );
  assert.equal(applied.code, 0, applied.stderr);
  assert.deepEqual(
    state.hooks.map(({ url }) => url),
    [OTHER],
  );
});

test('the normalized forms of an address from url_from are removed too', () => {
  const address = 'HTTPS://Chat.Example.com:443/services/Ab"ü?key=Cd';
  const policy = { webhooks: [{ url_from: 'CHAT_HOOK' }] } as unknown as ResolvedPolicy;
  const { values } = secretsOf(policy, { CHAT_HOOK: address });
  const { href, pathname, search } = new URL(address);
  const lower = (text: string) => text.replace(/%[0-9A-F]{2}/g, (found) => found.toLowerCase());
  for (const form of [
    href,
    lower(href),
    `${pathname}${search}`,
    lower(`${pathname}${search}`),
    lower(encodeURIComponent(address)),
    lower(encodeURIComponent(href)),
  ]) {
    assert.equal(redact(`x ${form} y`, values), 'x [redacted] y', form);
  }
  const short = secretsOf(policy, { CHAT_HOOK: 'https://h.example/hook' });
  assert.equal(redact('at /hook', short.values), 'at /hook');
});

test('url and url_from that resolve to one address are a duplicate that hides it', async () => {
  const { fake } = await world();
  for (const entries of [
    `  - { url_from: ONE }\n  - { url: "${HOOK}" }\n`,
    `  - { url: "${HOOK}" }\n  - { url_from: ONE }\n`,
    '  - { url_from: ONE }\n  - { url_from: TWO }\n',
  ]) {
    const file = defaults(`webhooks:\n${entries}`);
    const done = await planned(fake, file, { ONE: HOOK, TWO: HOOK });
    assert.equal(done.result.changes.length, 0);
    assert.deepEqual(
      done.result.blocked.map(({ key, code }) => [key, code]),
      [['webhooks.ONE', 'conflict.duplicate']],
    );
    assert.ok(!/T0ken|chat\.example/.test(done.stdout + done.stderr), done.stdout);
  }
  const file = defaults(`webhooks:\n  - { url_from: ONE }\n  - { url: "${HOOK}" }\n`);
  const shown = await run(
    ['inspect', 'config', '--project', 'g/p', '--config', file],
    fake,
    settings(fake, { ONE: HOOK }),
  );
  assert.ok(!/T0ken|chat\.example/.test(shown.stdout), shown.stdout);
});

test('variables whose names are not shown are still told apart', async () => {
  const { fake, state } = await world();
  state.hooks.push(heldHook('https://a.example/x'), heldHook('https://a.example/x'));
  const file = defaults('webhooks:\n  - { url_from: one }\n  - { url_from: two }\n');
  const done = await planned(fake, file, { one: OTHER, two: 'https://a.example/x' });
  assert.deepEqual(
    [...done.result.changes, ...done.result.blocked].map(({ key }) => key),
    ['webhooks.not shown (new 1)', 'webhooks.not shown (hook ' + state.hooks[0]?.id + ')'],
  );
  assert.ok(!/a\.example|N3wer/.test(done.stdout), done.stdout);
});

test('a saved plan holds no address, and one for a webhook that moved is refused', async () => {
  const { fake, state } = await world();
  state.hooks.push(heldHook(HOOK));
  const file = FROM(', events: [issues]');
  const out = join(directory(), 'plan.json');
  await run(['plan', '--config', file, '--out', out], fake, settings(fake, { CHAT_HOOK: HOOK }));
  assert.ok(!/T0ken|chat\.example/.test(readFileSync(out, 'utf8')));
  const applied = await run(
    ['apply', '--config', file, '--plan', out, '--yes'],
    fake,
    settings(fake, { CHAT_HOOK: OTHER }),
  );
  assert.match(applied.stderr, /no longer matches/);
  assert.equal(writes(fake).length, 0);
});

/** Each part of it is a marker that no output may hold. */
const SENTINEL = 'https://s3ntinel-host.example/services/S3ntinelPath"ü?key=S3ntinelQuery&x=1';

function assertHidden(output: string, what: string): void {
  assert.ok(!/s3ntinel/i.test(output), `${what} holds a part of the address:\n${output}`);
}

const SENTINEL_POLICY = `version: 1
groups:
  g:
    defaults:
      labels:
        - { name: bug, color: red }
      webhooks:
        - { url_from: CHAT_HOOK, token_from: HOOK_TOKEN, events: [push] }
`;

const NORMALIZED = new URL(SENTINEL);

/** Every way GitLab could repeat the address. */
const ECHOES = [
  SENTINEL,
  encodeURIComponent(SENTINEL),
  encodeURI(SENTINEL),
  JSON.stringify(SENTINEL),
  NORMALIZED.href,
  `${NORMALIZED.pathname}${NORMALIZED.search}`,
  encodeURIComponent(SENTINEL).replace(/%[0-9A-F]{2}/g, (found) => found.toLowerCase()),
].join(' ');

test('no command, format or file shows any part of an address from url_from', async () => {
  const { fake, state } = await world();
  const file = policy(SENTINEL_POLICY);
  const env = settings(fake, { CHAT_HOOK: SENTINEL, HOOK_TOKEN: 'tok-0123456789' });
  let seen = '';
  const shows = async (argv: string[]): Promise<void> => {
    for (const format of ['text', 'json']) {
      const done = await run([...argv, '--config', file, '--format', format], fake, {
        ...env,
        ask: async () => 'y',
      });
      assertHidden(done.stdout + done.stderr, `${argv.join(' ')} ${format}`);
      seen += done.stdout + done.stderr;
    }
  };
  const everything = async (): Promise<void> => {
    for (const argv of [
      ['config', 'validate'],
      ['inspect', 'config', '--group', 'g'],
      ['inspect', 'config', '--project', 'g/p'],
      ['plan'],
      ['audit'],
      ['apply', '--yes'],
      ['apply', '--yes', '--rotate-secrets', '--allow-destructive'],
    ]) {
      await shows(argv);
    }
  };

  await everything();
  assert.equal(state.hooks[0]?.url, SENTINEL);
  await everything();

  const out = join(directory(), 'plan.json');
  state.hooks.length = 0;
  await run(['plan', '--config', file, '--out', out], fake, env);
  assertHidden(readFileSync(out, 'utf8'), 'the saved plan');
  const saved = await run(['apply', '--config', file, '--plan', out, '--yes'], fake, env);
  assertHidden(saved.stdout + saved.stderr, 'apply of the saved plan');
  assert.equal(state.hooks.length, 1);

  state.hooks.length = 0;
  fake.force = ({ method, path }) =>
    method === 'POST' && path.endsWith('/hooks') ? { status: 201, body: { id: 1 } } : undefined;
  const unverified = await apply(fake, file, ['--yes'], env);
  assert.equal(
    unverified.outcomes.find(({ key }) => key.startsWith('web'))?.code,
    'verify.mismatch',
  );
  assertHidden(unverified.stdout + unverified.stderr, 'verify');
  assert.match(unverified.stdout, /GitLab holds no webhook for \\"CHAT_HOOK\\"/);

  for (const methods of [['GET'], ['POST', 'PUT', 'DELETE']]) {
    fake.force = ({ method, path }) =>
      methods.includes(method) && /\/(hooks|labels)(\/|$)/.test(path)
        ? { status: 400, body: { message: ECHOES } }
        : undefined;
    await everything();
    const config = loadConfig(file);
    const library = await planGroups({ config, env: env.env, host: fake.url });
    assertHidden(JSON.stringify(library), 'the library');
  }
  assert.match(seen, /HTTP 400/);

  /** What a run asks before, and apart from, the hooks themselves. */
  for (const endpoint of [
    /personal_access_tokens/,
    /\/metadata$/,
    /\/groups(\/|$)/,
    /\/projects(\/|$)/,
  ]) {
    let echoed = 0;
    fake.force = ({ method, path }) => {
      if (method !== 'GET' || !endpoint.test(path) || /\/(hooks|labels)(\/|$)/.test(path)) {
        return undefined;
      }
      echoed += 1;
      return { status: 400, body: { message: ECHOES } };
    };
    await shows(['audit']);
    assert.ok(echoed > 0, `audit does not request ${endpoint}`);
    await everything();
    const config = loadConfig(file);
    const library = await planGroups({ config, env: env.env, host: fake.url }).catch(
      (error: unknown) => String((error as Error).message),
    );
    assertHidden(JSON.stringify(library), 'the library');
  }
});

test('a URL-encoded secret is removed from a text', () => {
  const secret = 'https://h.example/a b?c=d&e=ü';
  for (const form of [encodeURIComponent(secret), encodeURI(secret)]) {
    assert.equal(redact(`x ${form} y`, [secret]), 'x [redacted] y');
  }
  assert.equal(redact('plain', ['lone\ud800surrogate']), 'plain');
});
