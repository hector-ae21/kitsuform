import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { planGroups, loadConfig } from '../src/index.js';
import { printable } from '../src/report/format.js';
import { TOKEN } from './support/fake-gitlab.js';
import type { FakeGitLab } from './support/fake-gitlab.js';
import { heldHook, heldVariable } from './support/fake-secrets.js';
import { directory, fakeGitLab, policy, run } from './support/harness.js';
import { publicKey } from './support/keys.js';

/** Values that only the environment of a run holds, one per use. */
const ENV = {
  GROUP_VALUE: 'grp-SeCrEt "quoted" \\back ü&=?',
  SUB_VALUE: 'sub-SeCrEt-0123456789',
  MASKED_VALUE: 'msk-SeCrEt-0123456789',
  HIDDEN_VALUE: 'hid-SeCrEt-0123456789',
  FILE_VALUE: 'fil-SeCrEt line one\nline two\n',
  HOOK_TOKEN: 'tok-SeCrEt-0123456789',
};

/** Values GitLab already holds, declared or not. */
const HELD = {
  declared: 'old-SeCrEt-declared-000',
  undeclared: 'old-SeCrEt-undeclared-000',
  other: 'old-SeCrEt-other-environment',
  path: 'T0SeCrEtPath9x8y7z6w5v',
  query: 'q-SeCrEt-0123456789',
};

const HOOK = `https://hooks.example.com/services/${HELD.path}?auth=${HELD.query}`;

const POLICY = `version: 1
groups:
  lab:
    variables:
      - { key: GROUP_VAR, value_from: GROUP_VALUE, raw: true }
    webhooks:
      - { url: "${HOOK}", token_from: HOOK_TOKEN }
    subgroups:
      team:
        variables:
          - { key: SUB_VAR, value_from: SUB_VALUE }
    defaults:
      variables:
        - { key: MASKED, value_from: MASKED_VALUE, masked: true, protected: true }
        - { key: HIDDEN, value_from: HIDDEN_VALUE, masked: true, hidden: true }
        - { key: FILE, value_from: FILE_VALUE, type: file, environment: production }
      webhooks:
        - { url: "${HOOK}", token_from: HOOK_TOKEN, events: [push] }
      deploy_keys:
        - { title: ci, key: "${publicKey(1)}", can_push: true }
      protected_branches:
        - { name: main, push: no one, merge: maintainers, deploy_keys: [ci] }
`;

/** Every way a secret could be written into a text. */
function formsOf(secret: string): string[] {
  const trimmed = secret.trim();
  return [
    ...new Set(
      [secret, trimmed].flatMap((text) => [
        text,
        printable(text),
        JSON.stringify(text).slice(1, -1),
        encodeURIComponent(text),
        encodeURI(text),
        Buffer.from(text).toString('base64').replace(/=+$/, ''),
      ]),
    ),
  ];
}

function assertSilent(output: string, what: string): void {
  for (const secret of [...Object.values(ENV), ...Object.values(HELD), TOKEN]) {
    for (const form of formsOf(secret)) {
      assert.ok(!output.includes(form), `${what} holds a secret, starting ${secret.slice(0, 3)}`);
    }
  }
}

async function world(): Promise<FakeGitLab> {
  const fake = await fakeGitLab();
  const group = fake.group('lab');
  fake.group('lab/team');
  const project = fake.project('lab/team/api');
  fake.tokenFacts['scopes'] = ['api'];
  fake.of(group).variables.push(heldVariable('GROUP_VAR', HELD.declared));
  fake
    .of(project)
    .variables.push(
      heldVariable('MASKED', HELD.declared),
      heldVariable('UNDECLARED', HELD.undeclared),
      heldVariable('FILE', HELD.other, { environment_scope: 'staging' }),
    );
  fake.of(project).hooks.push(heldHook(HOOK), heldHook(`${HOOK}x`));
  return fake;
}

/** Make GitLab refuse requests of the families, repeating everything it was sent or holds. */
function echoing(fake: FakeGitLab, methods: readonly string[]): void {
  fake.force = ({ method, path, body }) => {
    if (!methods.includes(method) || !/\/(variables|hooks|deploy_keys)(\/|$)/.test(path)) return;
    const everything = [JSON.stringify(body ?? {}), ...Object.values(ENV), ...Object.values(HELD)];
    return { status: 400, body: { message: everything.join(' ') } };
  };
}

const COMMANDS = [
  ['config', 'validate'],
  ['inspect', 'config', '--group', 'lab'],
  ['inspect', 'config', '--group', 'lab/team'],
  ['inspect', 'config', '--project', 'lab/team/api'],
  ['plan'],
  ['plan', '--rotate-secrets'],
  ['audit'],
  ['apply', '--yes', '--allow-destructive'],
  ['apply', '--yes', '--allow-destructive', '--rotate-secrets'],
  ['apply'],
];

async function everyCommand(file: string, fake: FakeGitLab, label: string): Promise<string> {
  let seen = '';
  const env = { KITSUFORM_HOST: fake.url, KITSUFORM_TOKEN: TOKEN, ...ENV };
  for (const command of COMMANDS) {
    for (const format of ['text', 'json']) {
      const argv = [...command, '--config', file, '--format', format];
      const { stdout, stderr } = await run(argv, fake, { env, ask: async () => 'y' });
      if (format === 'json') JSON.parse(stdout);
      assertSilent(stdout + stderr, `${label}: ${command.join(' ')} ${format}`);
      seen += stdout + stderr;
    }
  }
  for (const argv of [
    ['init', '--group', 'lab'],
    ['inspect', 'instance'],
  ]) {
    const { stdout, stderr } = await run(argv, fake, { env });
    assertSilent(stdout + stderr, `${label}: ${argv.join(' ')}`);
    seen += stdout + stderr;
  }
  return seen;
}

test('no command shows a secret when GitLab accepts everything', async () => {
  const fake = await world();
  const seen = await everyCommand(policy(POLICY), fake, 'accepted');
  assert.match(seen, /variables\.MASKED/);
  assert.ok(seen.includes('https://hooks.example.com/services/...?...'));
});

for (const [label, methods] of [
  ['reads refused', ['GET']],
  ['writes refused', ['POST', 'PUT', 'DELETE']],
] as const) {
  test(`no command shows a secret with ${label} by a GitLab that repeats it`, async () => {
    const fake = await world();
    echoing(fake, methods);
    const seen = await everyCommand(policy(POLICY), fake, label);
    assert.match(seen, /HTTP 400/);
  });
}

test('a saved plan and a failed library call hold no secret', async () => {
  const fake = await world();
  const file = policy(POLICY);
  const out = join(directory(), 'plan.json');
  const env = { KITSUFORM_HOST: fake.url, KITSUFORM_TOKEN: TOKEN, ...ENV };
  await run(['plan', '--config', file, '--out', out, '--rotate-secrets'], fake, { env });
  assertSilent(readFileSync(out, 'utf8'), 'the saved plan');
  const applied = await run(['apply', '--config', file, '--plan', out, '--yes'], fake, { env });
  assertSilent(applied.stdout + applied.stderr, 'apply of the saved plan');

  echoing(fake, ['GET']);
  const config = loadConfig(file);
  const plans = await planGroups({ config, env, host: fake.url });
  assertSilent(JSON.stringify(plans), 'the library');
});
