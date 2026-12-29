import assert from 'node:assert/strict';
import { test } from 'node:test';
import { worstExit } from '../src/exit.js';
import type { AuditResult, ExitCode, PlanResult } from '../src/types/index.js';
import { TOKEN } from './support/fake-gitlab.js';
import type { FakeGitLab } from './support/fake-gitlab.js';
import { directory, fakeGitLab, policy, run, runJson } from './support/harness.js';

const POLICY = `version: 1
groups:
  Lab:
    audit: {require_description: true, require_topics: true, require_type: true, max_topics: 1}
    exclude: [sandbox/**]
    defaults:
      general: {visibility: public}
      merge: {pipelines_must_succeed: false, skipped_pipelines_succeed: false}
    types:
      service:
        merge: {method: ff, merge_commit_template: ""}
    projects:
      team/API: {type: service}
      team/quiet: {manage: false}
`;

async function world(): Promise<FakeGitLab> {
  const fake = await fakeGitLab();
  fake.group('lab', { visibility: 'public' });
  fake.group('lab/team', { visibility: 'internal' });
  fake.project('lab/team/api', {
    visibility: 'private',
    only_allow_merge_if_pipeline_succeeds: true,
    description: 'An API',
    topics: ['a', 'b'],
  });
  fake.project('lab/team/web', { visibility: 'private' });
  fake.project('lab/team/quiet');
  fake.project('lab/sandbox/try');
  fake.project('lab/old', { archived: true });
  fake.project('lab/doomed', { marked_for_deletion_on: '2026-12-25' });
  return fake;
}

const planOf = (result: unknown): PlanResult => result as PlanResult;

test('plan lists changes, blocked, skipped and excluded', async () => {
  const fake = await world();
  const { code, document } = await runJson(['plan', '--config', policy(POLICY)], fake);
  assert.equal(code, 4);
  const result = planOf(document.groups[0]?.result);
  assert.deepEqual(
    result.changes.map(({ id, from, to, risk }) => [id, from, to, risk]),
    [
      ['lab/team/api#merge.method', 'merge', 'ff', 'normal'],
      ['lab/team/api#merge.pipelines_must_succeed', true, false, 'sensitive'],
    ],
  );
  assert.deepEqual(
    result.blocked.map(({ path, code: reason }) => [path, reason]),
    [
      ['lab/team/api', 'conflict.visibility'],
      ['lab/team/web', 'conflict.visibility'],
    ],
  );
  assert.deepEqual(result.skipped, [
    { path: 'lab/doomed', reason: 'pending-deletion' },
    { path: 'lab/old', reason: 'archived' },
    { path: 'lab/team/quiet', reason: 'unmanaged' },
  ]);
  assert.equal(result.excluded, 1);
  assert.equal(result.scanned, 2);
  const namespaces = fake.requests.filter((entry) => /^\/groups\/\d+$/.test(entry.path));
  assert.equal(namespaces.length, 1);

  const text = await run(['plan', '--config', policy(POLICY)], fake);
  assert.match(text.stdout, /merge\.method: "merge" -> "ff"\n/);
  assert.match(text.stdout, /pipelines_must_succeed: true -> false {2}\[sensitive\]/);
  assert.match(text.stdout, /\[blocked conflict\.visibility\] The group "lab\/team" is internal/);
  assert.match(text.stdout, /lab\/old: archived/);
});

test('a null boolean is false and a widened visibility is sensitive', async () => {
  const fake = await fakeGitLab();
  fake.group('g');
  fake.project('g/p', { visibility: 'private', allow_merge_on_skipped_pipeline: null });
  const file = policy(`version: 1
groups:
  g:
    defaults:
      general: {visibility: internal}
      merge: {skipped_pipelines_succeed: false, merge_commit_template: "", merged_results_pipelines: true}
`);
  fake.projects[0]!['merge_commit_template'] = null;
  delete fake.projects[0]!['merge_pipelines_enabled'];
  const { document } = await runJson(['plan', '--config', file], fake);
  const result = planOf(document.groups[0]?.result);
  assert.deepEqual(
    result.changes.map(({ key, risk }) => [key, risk]),
    [['general.visibility', 'sensitive']],
  );
  assert.deepEqual(
    result.blocked.map((entry) => entry.key),
    ['merge.merged_results_pipelines'],
  );
});

test('selectors narrow the run and unknown ones are usage errors', async () => {
  const fake = await world();
  const file = policy(POLICY);
  const select = (...options: string[]) => runJson(['plan', '--config', file, ...options], fake);

  for (const project of ['team/api', 'LAB/team/api']) {
    const { document } = await select('--project', project, '--group', 'lab');
    assert.equal(planOf(document.groups[0]?.result).scanned, 1);
  }
  const typed = await select('--type=service', '--concurrency', '1');
  assert.equal(planOf(typed.document.groups[0]?.result).scanned, 1);

  for (const [option, value, code] of [
    ['--project', 'nope', 'usage.unknown-project'],
    ['--group', 'nope', 'usage.unknown-group'],
    ['--type', 'nope', 'usage.unknown-type'],
  ] as const) {
    const result = await select(option, value);
    assert.equal(result.code, 2);
    assert.equal(result.document.error?.code, code);
  }
});

test('a declared project the group does not have is an error', async () => {
  const fake = await world();
  const file = policy('version: 1\ngroups:\n  lab:\n    projects:\n      team/apo: {}\n');
  const { code, document } = await runJson(['plan', '--config', file], fake);
  assert.equal(code, 2);
  assert.equal(document.groups[0]?.error?.code, 'config.unknown-project');
  assert.match(document.groups[0]!.error!.message, /"team\/apo"/);
});

test('audit reports findings', async () => {
  const fake = await world();
  const { code, document } = await runJson(['audit', '--config', policy(POLICY)], fake);
  assert.equal(code, 1);
  const result = document.groups[0]?.result as AuditResult;
  assert.deepEqual(
    result.findings.map(({ path, code }) => [path, code]),
    [
      ['lab/team/api', 'max_topics'],
      ['lab/team/web', 'require_description'],
      ['lab/team/web', 'require_topics'],
      ['lab/team/web', 'require_type'],
    ],
  );
  const text = await run(['audit', '--config', policy(POLICY)], fake);
  assert.match(text.stdout, /require_topics: has no topics/);
});

test('audit without rules says so, and a missing attribute is not a pass', async () => {
  const fake = await fakeGitLab();
  fake.group('g');
  fake.group('h');
  fake.project('g/p', {}, ['description']);
  fake.project('h/p');
  const file = policy(
    'version: 1\ngroups:\n  g:\n    audit: {require_description: true}\n  h: {}\n',
  );
  const { code, document, stderr } = await runJson(['audit', '--config', file], fake);
  assert.equal(code, 4);
  const result = document.groups[0]?.result as AuditResult;
  assert.equal(result.errors[0]?.code, 'gitlab.unreadable');
  assert.equal(result.scanned, 0);
  assert.match(stderr, /"h" declares no audit rules/);
});

test('exit precedence across groups and projects', async () => {
  const order: ExitCode[] = [5, 3, 2, 4, 1, 0];
  for (let at = 0; at < order.length; at += 1) {
    assert.equal(worstExit(order.slice(at).reverse()), order[at]);
  }
  assert.equal(worstExit([]), 0);

  const fake = await fakeGitLab();
  for (const name of ['same', 'changed', 'broken', 'denied', 'odd']) {
    fake.project(`${name}/p`, { merge_method: name === 'changed' ? 'merge' : 'ff' });
  }
  fake.projects[4]!['topics'] = 'not-a-list';
  fake.group('moved');
  const groups = (...names: string[]) =>
    policy(
      JSON.stringify({
        version: 1,
        groups: Object.fromEntries(
          names.map((name) => [
            name,
            { defaults: { merge: { method: 'ff' }, general: { topics: [] } } },
          ]),
        ),
      }),
    );
  const idOf = (path: string) =>
    fake.projects.find((project) => project['path_with_namespace'] === path)?.['id'];
  fake.force = ({ path }) => {
    if (path === `/projects/${idOf('broken/p')}`) return { status: 500 };
    if (path === `/projects/${idOf('denied/p')}`) return { status: 403 };
    if (path === '/groups/moved') return { status: 301 };
    return undefined;
  };
  const exit = async (...names: string[]) =>
    (await runJson(['plan', '--config', groups(...names)], fake)).code;

  assert.equal(await exit('same'), 0);
  assert.equal(await exit('same', 'changed'), 1);
  assert.equal(await exit('changed', 'denied'), 4);
  assert.equal(await exit('changed', 'odd'), 4);
  assert.equal(await exit('denied', 'moved'), 2);
  assert.equal(await exit('moved', 'absent'), 3);
  fake.force = ({ path }) =>
    path === `/projects/${idOf('broken/p')}`
      ? { status: 500, headers: { 'retry-after': '0' } }
      : undefined;
  assert.equal(await exit('absent', 'broken', 'changed'), 5);
});

test('a token rejected half way is an authentication error', async () => {
  const fake = await world();
  fake.force = ({ path }) => (/^\/projects\//.test(path) ? { status: 401 } : undefined);
  const { code } = await run(['plan', '--config', policy(POLICY)], fake);
  assert.equal(code, 3);
});

test('a policy for another host makes no request', async () => {
  const fake = await world();
  const file = policy('version: 1\nhost: https://evil.example\ngroups: {lab: {}}\n');
  for (const command of ['plan', 'audit']) {
    const { code, stderr } = await run([command, '--config', file], fake);
    assert.equal(code, 2);
    assert.ok(stderr.includes('pass --host "https://evil.example"'), stderr);
  }
  assert.equal(fake.requests.length, 0);
  const same = policy(`version: 1\nhost: ${fake.url}/\ngroups: {lab: {}}\n`);
  assert.equal((await run(['plan', '--config', same], fake)).code, 0);
});

test('the address comes from --host, then the variables, never the file', async () => {
  const fake = await world();
  const env = { GITLAB_TOKEN: TOKEN, CI_SERVER_URL: fake.url };
  assert.equal((await run(['inspect', 'instance'], undefined, { env })).code, 0);
  const flagged = await run(['inspect', 'instance', '--host', fake.url], undefined, {
    env: { KITSUFORM_TOKEN: TOKEN, KITSUFORM_HOST: 'https://unused.example' },
  });
  assert.equal(flagged.code, 0);
  const plain = await run(['inspect', 'instance', '--host', 'http://gitlab.example'], fake);
  assert.equal(plain.code, 2);
});

test('token problems are exit 3 and never show the token', async () => {
  const fake = await world();
  const inspect = async (env: Record<string, string>) =>
    (await runJson(['inspect', 'instance'], fake, { env })).document.error?.code;
  assert.equal(await inspect({ KITSUFORM_HOST: fake.url }), 'auth.missing');
  assert.equal(
    await inspect({ KITSUFORM_HOST: fake.url, KITSUFORM_TOKEN: 'a b c d e f g' }),
    'auth.malformed',
  );
  assert.equal(
    await inspect({ KITSUFORM_HOST: fake.url, KITSUFORM_TOKEN: 'wrong-token-value' }),
    'gitlab.auth',
  );
  const facts = fake.tokenFacts;
  fake.tokenFacts = { ...facts, scopes: ['read_user'] };
  assert.equal(await inspect({ KITSUFORM_HOST: fake.url, KITSUFORM_TOKEN: TOKEN }), 'auth.scope');
  fake.tokenFacts = { ...facts, revoked: true };
  assert.equal(
    await inspect({ KITSUFORM_HOST: fake.url, KITSUFORM_TOKEN: TOKEN }),
    'auth.inactive',
  );
});

test('inspect instance shows the facts and warns about expiry', async () => {
  const fake = await world();
  fake.tokenFacts['expires_at'] = '2027-01-01';
  const now = Date.parse('2026-12-25');
  const text = await run(['inspect', 'instance'], fake, { now });
  assert.match(text.stdout, /Version: 19\.7\.0\nEdition: CE \(free\)\nToken: ci reader \(group\)/);
  assert.match(text.stderr, /expires on 2027-01-01/);
  const early = await run(['inspect', 'instance'], fake, { now: Date.parse('2026-10-01') });
  assert.equal(early.stderr, '');

  fake.metadata = { version: '19.7.0-ee' };
  fake.tokenFacts['expires_at'] = null;
  for (const [user, kind] of [
    [{ bot: false }, 'personal'],
    [{ bot: true, username: 'project_1_bot' }, 'project'],
    [{ bot: true, username: 'ghost' }, 'bot'],
    [{}, 'unknown'],
  ] as const) {
    fake.user = user;
    const { document } = await runJson(['inspect', 'instance'], fake);
    assert.equal(document.instance?.token.kind, kind);
    assert.equal(document.instance?.edition, 'EE');
  }
  fake.metadata = { version: '19.7.0' };
  const { stdout } = await run(['inspect', 'instance'], fake);
  assert.match(stdout, /Edition: unknown\n/);
  assert.match(stdout, /Expires: never/);
});

test('every read command sends only GET', async () => {
  const fake = await world();
  const file = policy(POLICY);
  for (const argv of [
    ['plan', '--config', file],
    ['audit', '--config', file],
    ['inspect', 'instance'],
    ['config', 'validate', '--config', file],
  ]) {
    await runJson(argv, fake);
    await run(argv, fake);
  }
  assert.ok(fake.requests.length > 10);
  assert.deepEqual([...new Set(fake.requests.map((entry) => entry.method))], ['GET']);
});

test('config validate contacts nothing and needs no token', async () => {
  const fake = await fakeGitLab();
  const { code, document } = await runJson(
    ['config', 'validate', '--config', policy(POLICY)],
    fake,
    { env: { KITSUFORM_HOST: fake.url } },
  );
  assert.equal(code, 0);
  assert.deepEqual(document.groups[0]?.result, {
    types: ['service'],
    projects: ['team/API', 'team/quiet'],
  });
  const text = await run(['config', 'validate', '--config', policy(POLICY)], fake);
  assert.match(text.stdout, /Lab\n {2}Valid: 1 types, 2 declared projects\./);
  assert.equal(fake.requests.length, 0);
});

test('hostile names are escaped in text and the token is redacted', async () => {
  const fake = await fakeGitLab();
  const hostile = `x\u001b[2J\u202egnp.exe\n  lab/fake ${TOKEN}`;
  fake.group('g');
  fake.project('g/p', { description: hostile, default_branch: hostile }, ['wiki_access_level']);
  fake.project('g/\u202eq\u0007', { default_branch: 'main' });
  fake.metadata = { version: '1\u001b]0;', enterprise: false, plan: '\u2066' };
  const file = policy(`version: 1
groups:
  g:
    defaults:
      general: {default_branch: main, description: ""}
      features: {wiki: disabled}
`);
  const text = await run(['plan', '--config', file], fake);
  assert.doesNotMatch(text.stdout, /[\u001b\u202e\u2066\u0007]/);
  assert.match(text.stdout, /\\u202e/);
  assert.doesNotMatch(text.stdout, /^ {2}lab\/fake/m);
  await runJson(['plan', '--config', file], fake);

  fake.force = () => ({ status: 403, body: { message: `${TOKEN}\u001b` } });
  assert.doesNotMatch((await run(['plan', '--config', file], fake)).stderr, /\u001b/);
});

test('usage errors are exit 2, also as JSON', async () => {
  const cases: [string[], RegExp][] = [
    [['--format', 'text'], /No command given/],
    [['destroy'], /Unknown command "destroy"/],
    [['plan', '--force'], /Unknown option "--force"/],
    [['plan', '--yes'], /does not use --yes/],
    [['plan', '--config'], /--config needs a value/],
    [['plan', '--config', '--host'], /--config needs a value/],
    [['plan', '--help=1'], /takes no value/],
    [['plan', '--host', 'a', '--host', 'b'], /--host is given twice/],
    [['plan', '--concurrency', '17'], /from 1 to 16/],
    [['plan', '--format', 'xml'], /text or json/],
    [['config', 'validate', '--host', 'x'], /does not use --host/],
    [['inspect', 'instance', '--config', 'x'], /does not use --config/],
  ];
  for (const [argv, expected] of cases) {
    const result = await run(argv, undefined, { env: {} });
    assert.equal(result.code, 2, argv.join(' '));
    assert.match(result.stderr, expected);
  }
  const { document } = await runJson(['plan', '--config', 'no-such.yml'], undefined, { env: {} });
  assert.equal(document.command, 'plan');
  assert.equal(document.error?.code, 'config.unreadable');
  const unknown = await runJson(['nope', 'x', '--concurrency', '1'], undefined, { env: {} });
  assert.equal(unknown.document.command, 'nope x');
});

test('no argument at all prints the help', async () => {
  const bare = await run([], undefined, { env: {} });
  assert.equal(bare.code, 0);
  assert.equal(bare.stdout, (await run(['--help'], undefined, { env: {} })).stdout);
  assert.equal(bare.stderr, '');
});

test('help, version and the default policy file', async () => {
  const help = await run(['-h']);
  assert.match(help.stdout, /kitsuform inspect instance/);
  assert.match(help.stdout, /--concurrency <n>/);
  assert.equal((await run(['plan', '--version'])).stdout, '1.3.0');
  const previous = process.cwd();
  process.chdir(directory({ 'kitsuform.yml': 'version: 1\ngroups: {g: {}}\n' }));
  try {
    assert.equal((await run(['config', 'validate'])).code, 0);
  } finally {
    process.chdir(previous);
  }
});
