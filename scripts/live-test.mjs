/**
 * Check the built CLI against a real GitLab.
 *
 * It needs `KITSUFORM_HOST` and `KITSUFORM_TOKEN` (scope `api`), creates a group
 * named `kitsuform-live-<random>` and deletes it at the end. A second group, one
 * to share with and two users are made for the checks of groups and members, and
 * removed too; creating users needs a token of an administrator, and without one
 * those checks are left out. Variables, webhooks and deploy keys are checked in a
 * third group. A host that is not
 * on the loopback also needs `--confirm <group path>`, the existing group under
 * which the test group is created. Exits 1 when a check fails or a part stops.
 */

import { spawn } from 'node:child_process';
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { main } from '../dist/cli.js';
import { ALL_SETTINGS } from '../dist/config/shape.js';
import { resolveAddress } from '../dist/gitlab/address.js';
import { createClient, createWriter } from '../dist/gitlab/client.js';
import { olderThan } from '../dist/gitlab/instance.js';
import { KEYS_AT_CREATION } from '../dist/resources/protected-branches/adapter.js';
import { createWithProvenScope } from '../dist/resources/variables/scoped-create.js';

const DEPLOY_KEY = 'live deploy';
const bin = fileURLToPath(new URL('../bin/kitsuform.js', import.meta.url));

/** What only the environment of the runs holds, so that no output may hold it. */
const secrets = {
  LIVE_MASKED: `live-${randomBytes(12).toString('hex')}`,
  LIVE_HIDDEN: `live-${randomBytes(12).toString('hex')}`,
  LIVE_FILE: `live "${randomBytes(8).toString('hex')}"\r\n  second line \n`,
  LIVE_HOOK: `live-${randomBytes(12).toString('hex')}`,
  LIVE_PATH: `Live${randomBytes(12).toString('hex')}`,
};

/**
 * A value for every setting, away from what GitLab gives a new project, except
 * Service Desk: an instance without incoming email answers success when asked to
 * enable it and keeps it disabled.
 */
const SETTINGS = {
  general: {
    description: 'Made by the live test',
    visibility: 'internal',
    topics: ['live', 'test'],
    default_branch: 'stable',
    lfs: false,
    request_access: false,
    service_desk: false,
    emails: false,
  },
  features: Object.fromEntries(
    ALL_SETTINGS.filter((setting) => setting.section === 'features').map(({ name }) => [
      name,
      ['model_experiments', 'model_registry', 'security_and_compliance', 'pages'].includes(name)
        ? 'disabled'
        : 'private',
    ]),
  ),
  merge: {
    method: 'ff',
    squash: 'default_on',
    delete_source_branch: false,
    pipelines_must_succeed: true,
    skipped_pipelines_succeed: true,
    threads_must_be_resolved: true,
    resolve_outdated_threads: true,
    show_create_link: false,
    merge_commit_template: 'Merge %{source_branch}',
    squash_commit_template: '%{title}',
    suggestion_commit_message: 'Apply a suggestion',
    merged_results_pipelines: true,
    merge_trains: true,
  },
  ci: {
    config_path: 'ci/pipeline.yml',
    git_strategy: 'clone',
    git_depth: 7,
    timeout: 1200,
    public_jobs: false,
    shared_runners: false,
    group_runners: false,
    auto_cancel_pending_pipelines: false,
    prevent_outdated_deployments: false,
    allow_rollback_deployments: false,
    separated_caches: false,
    keep_latest_artifact: false,
    auto_devops: false,
  },
};

const host = (process.env.KITSUFORM_HOST ?? '').replace(/\/+$/, '');
const token = process.env.KITSUFORM_TOKEN ?? '';
const parent = process.argv[process.argv.indexOf('--confirm') + 1];
const confirmed = process.argv.includes('--confirm') ? parent : undefined;

if (!host || !token) stop('Set KITSUFORM_HOST and KITSUFORM_TOKEN.');
const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(new URL(host).hostname);
if (!loopback && !confirmed) {
  stop(`${host} is not on the loopback. Pass --confirm <group path> to test under that group.`);
}

let failures = 0;
let checks = 0;
let leftOut = 0;

/**
 * The checks each part makes when it runs to its end, with a token of an
 * administrator, on the loopback. A part adjusts its number for what it finds.
 */
const planned = { projects: 30, groups: 19, secrets: 14 };

const directory = mkdtempSync(join(tmpdir(), 'kitsuform-live-'));
const name = `kitsuform-live-${randomBytes(4).toString('hex')}`;
const groups = [];
const users = [];
try {
  /** One after another: a new instance can fail to create several groups at once. */
  await attempt('projects', async () => test(await createGroup(name)));
  await attempt('groups', async () => testGroups(await createGroup(`${name}-g`)));
  await attempt('secrets', async () => testSecrets(await createGroup(`${name}-s`)));
} finally {
  rmSync(directory, { recursive: true, force: true });
  for (const group of groups.reverse()) await removeGroup(group);
  for (const user of users) await removeUser(user);
}
console.log(`${checks} checks, ${failures} failed, ${leftOut} left out.`);
process.exitCode = failures === 0 ? 0 : 1;

function stop(message) {
  console.error(message);
  process.exit(1);
}

function clean(text) {
  return text.split(token).join('[token]');
}

async function attempt(what, run) {
  const before = checks;
  try {
    await run();
  } catch (error) {
    failures += 1;
    const missed = Math.max(0, planned[what] - (checks - before));
    leftOut += missed;
    console.error(`STOPPED: the ${what} run, so ${missed} of its checks were left out.`);
    console.error(clean(String(error?.stack ?? error)));
    return;
  }
  if (checks - before === planned[what]) return;
  failures += 1;
  console.error(
    `FAIL  the ${what} run made ${checks - before} checks and expects ${planned[what]}.`,
  );
}

function check(what, holds, detail) {
  checks += 1;
  if (holds) {
    console.log(`ok    ${what}`);
    return;
  }
  failures += 1;
  console.error(`FAIL  ${what}`);
  if (detail !== undefined) console.error(clean(String(detail)));
}

async function api(method, path, body) {
  const response = await fetch(`${host}/api/v4${path}`, {
    method,
    headers: { 'PRIVATE-TOKEN': token, 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    redirect: 'manual',
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${clean(text)}`);
  return text === '' ? undefined : JSON.parse(text);
}

async function createGroup(path) {
  const above = confirmed
    ? await api('GET', `/groups/${encodeURIComponent(confirmed)}`)
    : undefined;
  const group = await api('POST', '/groups', {
    name: path,
    path,
    visibility: 'internal',
    ...(above ? { parent_id: above.id } : {}),
  });
  groups.push(group);
  const fullPath = confirmed ? `${confirmed}/${path}` : path;
  if (group.full_path !== fullPath) {
    throw new Error(`Pass --confirm the full path of the group, as GitLab writes it.`);
  }
  return { id: group.id, full_path: fullPath };
}

async function removeUser({ id, username }) {
  try {
    await api('DELETE', `/users/${id}?hard_delete=true`);
    console.log(`Deleted the user ${username}.`);
  } catch (error) {
    failures += 1;
    console.error(`Delete the user ${username} by hand. ${clean(error.message)}`);
  }
}

async function removeGroup({ id, full_path: path }) {
  try {
    await api('DELETE', `/groups/${id}`);
    console.log(`Deleted the group ${path}.`);
  } catch (error) {
    failures += 1;
    console.error(`Delete the group ${path} by hand. ${clean(error.message)}`);
  }
}

/** A new SSH public key, in the form GitLab takes. */
function publicKey() {
  const { publicKey: key } = generateKeyPairSync('ed25519');
  const raw = key.export({ type: 'spki', format: 'der' }).subarray(-32);
  const part = (bytes) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(bytes.length);
    return Buffer.concat([length, bytes]);
  };
  const type = Buffer.from('ssh-ed25519');
  return `ssh-ed25519 ${Buffer.concat([part(type), part(raw)]).toString('base64')}`;
}

/**
 * A project with a second branch, a deploy key that can push and a label. It is
 * returned once GitLab has protected the default branch, which happens some time
 * after the project is created.
 */
async function createProject(namespace, path) {
  const { id } = await api('POST', '/projects', {
    name: path,
    path,
    namespace_id: namespace,
    visibility: 'private',
    initialize_with_readme: true,
  });
  for (let tries = 0; tries < 60; tries += 1) {
    if ((await api('GET', `/projects/${id}/protected_branches`)).length > 0) break;
    await delay(1000);
  }
  await api('POST', `/projects/${id}/repository/branches`, { branch: 'stable', ref: 'main' });
  await api('POST', `/projects/${id}/deploy_keys`, {
    title: DEPLOY_KEY,
    key: publicKey(),
    can_push: true,
  });
  await api('POST', `/projects/${id}/labels`, { name: 'enhancement', color: '#000000' });
  return id;
}

/** Run the built CLI. */
function command(argv) {
  const child = spawn(process.execPath, [bin, ...argv], {
    env: { ...process.env, ...secrets, KITSUFORM_HOST: host, KITSUFORM_TOKEN: token },
  });
  const out = [];
  const err = [];
  child.stdout.on('data', (chunk) => out.push(chunk));
  child.stderr.on('data', (chunk) => err.push(chunk));
  return new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', (code) => {
      const stdout = Buffer.concat(out).toString();
      const stderr = Buffer.concat(err).toString();
      if (`${stdout}${stderr}`.includes(token)) check('the output holds no token', false);
      for (const [variable, secret] of Object.entries(secrets)) {
        const forms = [secret.trim(), JSON.stringify(secret.trim()).slice(1, -1)];
        if (forms.some((form) => `${stdout}${stderr}`.includes(form))) {
          check(`the output holds no ${variable}`, false);
        }
      }
      resolve({ code, stdout, output: clean(`${stdout}${stderr}`) });
    });
  });
}

/** Run the built CLI with JSON output. */
async function cli(argv) {
  const { code, stdout, output } = await command([...argv, '--format', 'json']);
  let document;
  try {
    document = JSON.parse(stdout);
  } catch {
    throw new Error(`The CLI did not answer JSON (exit ${code}): ${output}`);
  }
  const result = document.groups?.[0]?.result;
  return { code, document, result, output };
}

/** Write a policy file. JSON is YAML. */
function policy(file, path, defaults) {
  const target = join(directory, file);
  writeFileSync(target, JSON.stringify({ version: 1, groups: { [path]: { defaults } } }));
  return target;
}

async function snapshot(ids) {
  const state = [];
  for (const id of ids) {
    const project = await api('GET', `/projects/${id}`);
    delete project.last_activity_at;
    delete project.updated_at;
    state.push({
      project,
      branches: await api('GET', `/projects/${id}/protected_branches`),
      tags: await api('GET', `/projects/${id}/protected_tags`),
      labels: await api('GET', `/projects/${id}/labels`),
    });
  }
  return JSON.stringify(state);
}

/** The role levels of a rule, without its deploy keys. */
function levels(entries) {
  return entries.filter((entry) => !entry.deploy_key_id).map((entry) => entry.access_level);
}

async function emptyPlan(what, file) {
  const run = await cli(['plan', '--config', file]);
  check(
    what,
    run.code === 0 && run.result.changes.length === 0 && run.result.blocked.length === 0,
    run.output,
  );
}

async function applies(what, file, options = []) {
  const run = await cli(['apply', '--config', file, '--yes', ...options]);
  const all = run.result?.outcomes.every((outcome) => outcome.status === 'applied');
  check(what, run.code === 0 && all, run.output);
  return run;
}

/**
 * Leave what a run that stopped half way through a tag change leaves: the
 * temporary rule beside the rule in one project, and without it in the other.
 */
async function interrupted([first, second], file) {
  const lock = (project, name) =>
    api('POST', `/projects/${project}/protected_tags`, { name, create_access_level: 0 });
  await lock(first, 'v**');
  await lock(first, 'v***');
  await lock(second, 'v**');
  await api('DELETE', `/projects/${second}/protected_tags/${encodeURIComponent('v*')}`);
  await applies('a plan and apply after an interruption finish the tag rules', file);
  for (const project of [first, second]) {
    const tags = await api('GET', `/projects/${project}/protected_tags`);
    check(
      `project ${project} has no temporary tag rule left`,
      tags.map((tag) => tag.name).join() === 'v*' &&
        tags[0].create_access_levels[0].access_level === 30,
      JSON.stringify(tags),
    );
  }
  await emptyPlan('the plan after the interruption is empty', file);
}

/**
 * Change a tag rule while the question of `apply` is open. There is no terminal
 * here, so the CLI runs in this process with its own answer.
 */
async function changedWhileAsking(project, path, updated) {
  const file = policy('asked.yml', path, {
    ...updated,
    merge: { ...updated.merge, method: 'merge' },
    protected_tags: [{ name: 'v*', create: 'maintainers' }],
  });
  const output = [];
  const code = await main(['apply', '--config', file, '--format', 'json'], {
    env: { KITSUFORM_HOST: host, KITSUFORM_TOKEN: token },
    stdout: (text) => output.push(text),
    stderr: () => {},
    ask: async () => {
      await api('DELETE', `/projects/${project}/protected_tags/${encodeURIComponent('v*')}`);
      await api('POST', `/projects/${project}/protected_tags`, {
        name: 'v*',
        create_access_level: 0,
      });
      return 'y';
    },
  });
  const [{ result }] = JSON.parse(output.join('\n')).groups;
  const changed = result.outcomes.filter((outcome) => outcome.code === 'conflict.changed');
  check(
    'what changed while the question was open is not written',
    code === 4 && changed.length === 1 && changed[0].key === 'protected_tags.v*',
    output.join('\n'),
  );
  const [tag] = await api('GET', `/projects/${project}/protected_tags`);
  check('the changed tag rule is left as it was', tag.create_access_levels[0].access_level === 0);
}

/** Whether this GitLab gives a group variable with a scope to every environment. */
async function dropsScope(groupId) {
  const base = `/groups/${groupId}/variables`;
  const made = await api('POST', base, {
    key: 'PROBE',
    value: randomBytes(12).toString('hex'),
    environment_scope: 'probe/*',
  });
  const filter = encodeURIComponent(made.environment_scope);
  await api('DELETE', `${base}/PROBE?filter[environment_scope]=${filter}`);
  return made.environment_scope !== 'probe/*';
}

/**
 * Where the scope is dropped, the write that proves it has to leave nothing and
 * never send the value. It is called directly, since the plan may block it first.
 */
async function placeholderWrite(groupId) {
  const connection = { address: resolveAddress(host, process.env), token, secrets: [] };
  const reader = createClient(connection);
  const writer = createWriter(connection);
  const sent = [];
  const recorded = {
    ...writer,
    post: (path, body) => {
      sent.push(body);
      return writer.post(path, body);
    },
    put: (path, body) => {
      sent.push(body);
      return writer.put(path, body);
    },
  };
  const base = `/groups/${groupId}/variables`;
  const failure = await createWithProvenScope(
    { reader, writer: recorded },
    { base, key: 'DIRECT', environment: 'review/*', body: {}, value: secrets.LIVE_MASKED },
  );
  check(
    'the placeholder write fails and never sends the value',
    failure?.code === 'verify.mismatch' && !JSON.stringify(sent).includes(secrets.LIVE_MASKED),
    failure?.message,
  );
  const held = await api('GET', base);
  check(
    'the placeholder write leaves nothing',
    held.every((variable) => variable.key !== 'DIRECT'),
  );
}

/**
 * What this GitLab would accept and then ignore has to be blocked before any
 * write, where it says enough to know. It is checked here, and then left out or
 * made by hand, so that the checks that follow can run.
 */
async function withinReach(groupId, projectId, path, declared, file) {
  const { version, enterprise, plan } = await api('GET', '/metadata');
  const oldKeys = !enterprise && olderThan(version, KEYS_AT_CREATION);
  const drops = await dropsScope(groupId);
  /** An instance that names no plan is only known to lack it when it refuses the hooks. */
  const foreseen =
    drops &&
    (plan
      ? plan === 'free'
      : await api('GET', `/groups/${groupId}/hooks`).then(
          () => false,
          () => true,
        ));
  if (oldKeys || foreseen) {
    planned.secrets += 1;
    const expected = [
      ...(oldKeys ? [`${path}/app#protected_branches.stable`] : []),
      ...(foreseen ? [`${path}#variables.SHARED@review/*`] : []),
    ];
    const run = await cli(['plan', '--config', file]);
    const blocked = run.result.blocked
      .filter((entry) => entry.code === 'unavailable.setting')
      .map((entry) => entry.id);
    check(
      'what this GitLab would ignore is blocked before any write',
      run.code === 4 && blocked.sort().join() === expected.sort().join(),
      run.output,
    );
  }
  if (oldKeys) {
    console.log(`GitLab ${version} ignores deploy keys on a new rule: the branch is made by hand.`);
    await api('POST', `/projects/${projectId}/protected_branches`, {
      name: 'stable',
      push_access_level: 0,
      merge_access_level: 40,
    });
  }
  if (drops) {
    console.log('This GitLab drops the scope of a group variable: it is left out.');
    planned.secrets += 2;
    await placeholderWrite(groupId);
    declared.variables = [];
    groupFile('secrets.yml', path, declared);
  }
}

/**
 * Variables, webhooks and deploy keys. The policy files hold the names of
 * environment variables and keys made here, and nothing GitLab answered.
 */
async function testSecrets({ id: groupId, full_path: path }) {
  const { id } = await api('POST', '/projects', {
    name: 'app',
    path: 'app',
    namespace_id: groupId,
    visibility: 'private',
    initialize_with_readme: true,
  });
  const hook = `https://hooks.example.com/services/${secrets.LIVE_PATH}?auth=${secrets.LIVE_HOOK}`;
  const [oldKey, newKey] = [publicKey(), publicKey()];
  const ci = (key) => ({ title: 'ci', key, can_push: true });
  const variables = [
    { key: 'MASKED', value_from: 'LIVE_MASKED', masked: true, protected: true },
    { key: 'HIDDEN', value_from: 'LIVE_HIDDEN', hidden: true },
    { key: 'FILE', value_from: 'LIVE_FILE', type: 'file', environment: 'production' },
  ];
  const declared = {
    variables: [{ key: 'SHARED', value_from: 'LIVE_MASKED', environment: 'review/*' }],
    defaults: {
      variables,
      webhooks: [{ url: hook, token_from: 'LIVE_HOOK', events: ['merge_requests', 'releases'] }],
      deploy_keys: [ci(oldKey)],
      protected_branches: [
        { name: 'stable', push: 'no one', merge: 'maintainers', deploy_keys: ['ci'] },
      ],
    },
  };
  const first = groupFile('secrets.yml', path, declared);
  await withinReach(groupId, id, path, declared, first);
  await applies('variables, a webhook and a deploy key named by a branch are made', first);
  await emptyPlan('the second plan of the secrets is empty', first);
  const file = await api(
    'GET',
    `/projects/${id}/variables/FILE?filter[environment_scope]=production`,
  );
  check('a file keeps its line ends', file.value === secrets.LIVE_FILE);
  const [made] = await api('GET', `/projects/${id}/hooks`);
  const { version } = await api('GET', '/version');
  const tells = Number.parseInt(version, 10) >= 19;
  if (!tells) console.log('This GitLab does not say whether a webhook has a token: not checked.');
  check(
    tells ? 'the webhook has its token and its events' : 'the webhook has its events',
    (!tells || made.token_present) && made.merge_requests_events && !made.push_events,
  );

  await api('PUT', `/projects/${id}/variables/MASKED`, { value: 'changed-by-hand' });
  await api('PUT', `/projects/${id}/hooks/${made.id}`, { url: hook, issues_events: true });
  const drifted = await cli(['apply', '--config', first, '--yes']);
  check(
    'writing over a value changed by hand needs the flag',
    drifted.code === 4 && drifted.result.outcomes.every((o) => o.status === 'blocked'),
    drifted.output,
  );
  await applies('what was changed by hand is put back', first, ['--allow-destructive']);
  await emptyPlan('the plan after putting it back is empty', first);
  await applies('hidden values and tokens are rotated', first, [
    '--allow-destructive',
    '--rotate-secrets',
  ]);

  const replaced = groupFile('replaced.yml', path, {
    variables: [{ key: 'SHARED', environment: 'review/*', state: 'absent' }],
    defaults: {
      ...declared.defaults,
      variables: [variables[0], { key: 'HIDDEN', state: 'absent' }],
      webhooks: [{ url: hook, state: 'absent' }],
      deploy_keys: [ci(newKey), { key: oldKey, state: 'absent' }],
    },
  });
  await applies('a key is replaced and the rest removed', replaced, ['--allow-destructive']);
  await emptyPlan('the plan after the removals is empty', replaced);
  const keys = await api('GET', `/projects/${id}/deploy_keys`);
  const rules = await api('GET', `/projects/${id}/protected_branches`);
  const stable = rules.find((rule) => rule.name === 'stable');
  check(
    'the branch names the new deploy key only',
    keys.length === 1 &&
      stable?.push_access_levels
        .filter((entry) => entry.deploy_key_id)
        .map((e) => e.deploy_key_id)
        .join() === String(keys[0].id),
  );

  const written = join(directory, 'init-secrets.yml');
  const exported = await command(['init', '--group', path, '--out', written]);
  check('init leaves the families out', exported.code === 0, exported.output);
  const shown = await cli(['inspect', 'config', '--config', first, '--project', `${path}/app`]);
  check('inspect config answers', shown.code === 0, shown.output);

  const grouped = groupFile('group-hooks.yml', path, { webhooks: [{ url: hook }] });
  const planned = await cli(['plan', '--config', grouped]);
  const blocked = planned.result.blocked.map((entry) => entry.code);
  check(
    'the webhook of a group is made or blocked for its tier',
    blocked.join() === 'unavailable.setting' || planned.result.changes.length === 1,
    planned.output,
  );
}

/** Run every check. What this GitLab does not return cannot be set, so it is left out. */
async function test({ id: groupId, full_path: path }) {
  const sub = await api('POST', '/groups', {
    name: 'sub',
    path: 'sub',
    parent_id: groupId,
    visibility: 'internal',
  });
  const first = await createProject(groupId, 'one');
  const second = await createProject(sub.id, 'two');
  const ids = [first, second];
  await api('POST', `/groups/${groupId}/labels`, { name: 'inherited', color: '#000000' });

  const sample = await api('GET', `/projects/${first}`);
  const settings = structuredClone(SETTINGS);
  const unavailable = [];
  for (const { key, section, name: setting, shape } of ALL_SETTINGS) {
    if (settings[section]?.[setting] === undefined) {
      throw new Error(`The live test has no value for ${key}.`);
    }
    if (shape.attribute in sample) continue;
    delete settings[section][setting];
    unavailable.push(key);
  }
  console.log(`Not returned by this GitLab, left out: ${unavailable.join(', ') || 'nothing'}.`);

  const main = { name: 'main', push: 'no one', merge: 'maintainers', deploy_keys: [DEPLOY_KEY] };
  const release = {
    name: 'release/*',
    push: 'maintainers',
    merge: 'developers',
    allow_force_push: true,
  };
  const tag = { name: 'v*', create: 'maintainers' };
  const bug = { name: 'bug', color: 'red', description: 'Something is broken' };
  const feature = { name: 'feature', color: '#0f0', renamed_from: 'enhancement' };
  const complete = {
    ...settings,
    protected_branches: [main, release],
    protected_tags: [tag],
    labels: [bug, feature],
  };
  const initial = policy('initial.yml', path, complete);

  const applied = await applies('a first apply makes every key of every family', initial, [
    '--allow-destructive',
  ]);
  const keys = new Set(applied.result?.outcomes.map((outcome) => outcome.key));
  const equal = ALL_SETTINGS.map((setting) => setting.key).filter(
    (key) => !unavailable.includes(key) && !keys.has(key),
  );
  console.log(`Already as asked in a new project: ${equal.join(', ') || 'nothing'}.`);
  await emptyPlan('the second plan is empty', initial);
  for (const project of ids) {
    const held = await api('GET', `/projects/${project}`);
    check(
      `project ${project} holds the visibility and the default branch`,
      held.visibility === 'internal' && held.default_branch === 'stable',
      `${held.visibility} ${held.default_branch}`,
    );
  }

  const updated = {
    ...complete,
    protected_branches: [
      { ...main, push: 'developers' },
      { ...release, push: 'no one' },
    ],
    protected_tags: [{ ...tag, create: 'developers' }],
    labels: [{ name: 'defect', color: 'blue', renamed_from: 'bug' }, feature],
  };
  const revised = policy('updated.yml', path, updated);
  await applies('every family is updated', revised);
  await emptyPlan('the plan after the update is empty', revised);
  for (const project of ids) {
    const branches = await api('GET', `/projects/${project}/protected_branches`);
    const rule = (wanted) => branches.find((branch) => branch.name === wanted);
    const keyed = rule('main')?.push_access_levels.filter((entry) => entry.deploy_key_id);
    check(`project ${project} keeps the deploy key on main`, keyed?.length === 1, keyed?.length);
    check(
      `project ${project} has main opened and release closed`,
      levels(rule('main').push_access_levels).includes(30) &&
        levels(rule('release/*').push_access_levels).every((level) => level === 0) &&
        rule('release/*').allow_force_push === true,
      JSON.stringify(branches),
    );
    const tags = await api('GET', `/projects/${project}/protected_tags`);
    check(
      `project ${project} has one tag rule, for developers`,
      tags.length === 1 && tags[0].create_access_levels[0].access_level === 30,
      JSON.stringify(tags),
    );
    const labels = await api('GET', `/projects/${project}/labels`);
    const names = labels.map((label) => label.name).sort();
    check(
      `project ${project} has the renamed labels`,
      names.join() === 'defect,feature,inherited',
      names.join(),
    );
  }

  const planned = join(directory, 'plan.json');
  const third = policy('third.yml', path, {
    ...updated,
    merge: { ...updated.merge, method: 'merge' },
  });
  await cli(['plan', '--config', third, '--out', planned]);
  await api('PUT', `/projects/${first}`, { merge_method: 'rebase_merge' });
  const before = await snapshot(ids);
  const stale = await cli(['apply', '--config', third, '--plan', planned, '--yes']);
  check(
    'a saved plan is refused after GitLab changes',
    stale.code === 2 && stale.document.error?.code === 'plan.stale',
    stale.output,
  );
  check('the refused plan changed nothing', (await snapshot(ids)) === before);
  await applies('the policy is applied again', revised);
  await interrupted(ids, revised);
  await changedWhileAsking(first, path, updated);
  await applies('the policy is applied once more', revised);

  const removal = policy('removal.yml', path, {
    ...updated,
    labels: [{ name: 'feature', state: 'absent' }],
  });
  const kept = await snapshot(ids);
  const refused = await cli(['apply', '--config', removal, '--yes']);
  check(
    'a destructive change is refused with --yes alone',
    refused.code === 4 && refused.result.outcomes.every((o) => o.status === 'blocked'),
    refused.output,
  );
  check('the refused removal changed nothing', (await snapshot(ids)) === kept);

  const typo = policy('typo.yml', path, { ...updated, merge: { metod: 'merge' } });
  const wrong = await cli(['apply', '--config', typo, '--yes']);
  check('a policy typo is refused', wrong.code === 2, wrong.output);
  check('a policy typo changes nothing', (await snapshot(ids)) === kept);

  await applies('a destructive change is made when allowed', removal, ['--allow-destructive']);
  await emptyPlan('the last plan is empty', removal);
}

/**
 * A new user of the instance, or nothing when the token may not make one. The
 * username is the one asked for, so that policy files hold no text of the answer.
 */
async function createUser(suffix) {
  const username = `${name}-${suffix}`;
  try {
    const { id } = await api('POST', '/users', {
      username,
      name: username,
      email: `${username}@example.invalid`,
      password: randomBytes(24).toString('base64'),
      skip_confirmation: true,
    });
    const user = { id, username };
    users.push(user);
    return user;
  } catch (error) {
    if (!/: 403 /.test(error.message)) throw error;
    return undefined;
  }
}

/** A policy of groups. */
function groupFile(file, path, group) {
  const target = join(directory, file);
  writeFileSync(target, JSON.stringify({ version: 1, groups: { [path]: group } }));
  return target;
}

/** The direct members of a group or project, as `username:level`. */
async function membersOf(kind, id) {
  const members = await api('GET', `/${kind}/${id}/members`);
  return members.map((member) => `${member.username}:${member.access_level}`).sort();
}

/** Group settings, members, shares, `inspect config` and `init`. */
async function testGroups({ id: groupId, full_path: path }) {
  const shared = await createGroup(`${name}-shared`);
  const sub = await api('POST', '/groups', {
    name: 'sub',
    path: 'sub',
    parent_id: groupId,
    visibility: 'internal',
  });
  const project = await api('POST', '/projects', {
    name: 'app',
    path: 'app',
    namespace_id: sub.id,
    visibility: 'internal',
  });
  const [ana, bo] = [await createUser('ana'), await createUser('bo')];
  if (!ana || !bo) console.log('The token cannot create users, so members are not checked.');
  const people = Boolean(ana && bo);
  if (!people) planned.groups -= 5;
  const me = (await api('GET', '/user')).username;
  const day = (days) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

  const settings = {
    description: 'Made by the live test:\n"quoted" # not a comment',
    visibility: 'private',
    request_access: false,
    project_creation: 'maintainer',
    subgroup_creation: 'owner',
    two_factor: { required: false, grace_period: 72 },
    lfs: false,
    emails: false,
    mentions: false,
    shared_runners: 'disabled_and_overridable',
    default_branch: 'trunk',
    default_branch_protection: {
      push: 'no one',
      merge: 'developers',
      allow_force_push: true,
      developers_can_initial_push: true,
    },
  };
  const members = people
    ? {
        members: {
          [me]: 'owner',
          [ana.username]: { level: 'developer', expires: day(30) },
        },
      }
    : {};
  const declared = {
    settings,
    ...members,
    shared_with: { [shared.full_path]: 'reporter' },
    subgroups: {
      sub: {
        settings: { visibility: 'private', description: 'below' },
        ...(people ? { members: { [ana.username]: 'maintainer' } } : {}),
      },
    },
    defaults: {
      general: { visibility: 'private' },
      shared_with: { [shared.full_path]: 'guest' },
      ...(people ? { members: { [bo.username]: 'developer' } } : {}),
    },
  };
  /** With instance runners off in the group, a project cannot keep them on. */
  const first = groupFile('groups.yml', path, declared);
  await applies('a first apply makes every key of a group, its members and shares', first);
  await emptyPlan('the second plan of the group is empty', first);
  const held = await api('GET', `/groups/${groupId}`);
  check(
    'the group holds what is asked',
    held.visibility === 'private' &&
      held.mentions_disabled === true &&
      held.default_branch === 'trunk' &&
      held.shared_with_groups[0]?.group_access_level === 20,
    JSON.stringify(held),
  );
  if (people) {
    const got = await membersOf('projects', project.id);
    check('the project has its member', got.includes(`${bo.username}:30`), got.join());
  }

  const updated = {
    ...declared,
    settings: { ...settings, lock_sharing: true },
    ...(people ? { members: { [me]: 'owner', [ana.username]: 'developer' } } : {}),
    shared_with: { [shared.full_path]: 'developer' },
    subgroups: {
      sub: { ...declared.subgroups.sub, settings: { visibility: 'private', lock_sharing: true } },
    },
  };
  const second = groupFile('groups-updated.yml', path, updated);
  await applies('shares, expiries and locks are changed', second, ['--allow-destructive']);
  await emptyPlan('the plan of the group after the update is empty', second);

  const inspected = await cli(['inspect', 'config', '--config', second, '--group', path]);
  check(
    'inspect config shows the keys of the group',
    inspected.code === 0 &&
      inspected.document.policy.entries.some((entry) => entry.key === 'settings.lock_sharing'),
    inspected.output,
  );

  if (people) {
    await api('POST', `/groups/${groupId}/members`, { user_id: bo.id, access_level: 30 });
    const exact = groupFile('groups-exact.yml', path, { ...updated, members_mode: 'exact' });
    const refused = await cli(['apply', '--config', exact, '--yes']);
    check('removing a member needs the flag', refused.code === 4, refused.output);
    await applies('a member not listed is removed', exact, ['--allow-destructive']);
    const top = await membersOf('groups', groupId);
    const below = await membersOf('projects', project.id);
    check(
      'the member left the group and kept the project',
      !top.includes(`${bo.username}:30`) && below.includes(`${bo.username}:30`),
      `${top.join()} | ${below.join()}`,
    );
    const alone = groupFile('groups-alone.yml', path, { members: {}, members_mode: 'exact' });
    const planned = await cli(['plan', '--config', alone]);
    check(
      'the token is never removed',
      planned.result.blocked.some((entry) => entry.code === 'conflict.self'),
      planned.output,
    );
  }

  if (confirmed) planned.groups -= 2;
  else {
    const kept = groupFile('confined.yml', path, {
      settings: { prevent_outside_sharing: true },
    });
    await applies('sharing is kept inside the group', kept);
    const outside = groupFile('outside.yml', path, {
      shared_with: { [shared.full_path]: 'maintainer' },
    });
    const blocked = await cli(['plan', '--config', outside]);
    check(
      'a share with a group from outside is blocked, not attempted',
      blocked.code === 4 && blocked.result.blocked[0]?.code === 'conflict.sharing-locked',
      blocked.output,
    );
  }

  const written = join(directory, 'init.yml');
  const made = await command(['init', '--group', path, '--out', written]);
  check('init writes a policy', made.code === 0, made.output);
  await emptyPlan('the plan of what init wrote is empty', written);

  const open = (visibility) => ({
    settings: { visibility },
    subgroups: { sub: { settings: { visibility } } },
    defaults: { general: { visibility } },
  });
  const wider = groupFile('wider.yml', path, open('internal'));
  await applies('a wider visibility is applied from the top', wider);
  await emptyPlan('the plan after widening is empty', wider);
  const narrower = groupFile('narrower.yml', path, open('private'));
  await applies('a narrower visibility is applied from the bottom', narrower);
  await emptyPlan('the plan after narrowing is empty', narrower);
}
