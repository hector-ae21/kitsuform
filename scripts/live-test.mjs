/**
 * Check the built CLI against a real GitLab.
 *
 * It needs `KITSUFORM_HOST` and `KITSUFORM_TOKEN` (scope `api`), creates a group
 * named `kitsuform-live-<random>` and deletes it at the end. A host that is not
 * on the loopback also needs `--confirm <group path>`, the existing group under
 * which the test group is created. Exits 1 when a check fails.
 */

import { spawnSync } from 'node:child_process';
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { main } from '../dist/cli.js';
import { ALL_SETTINGS } from '../dist/config/shape.js';

const DEPLOY_KEY = 'live deploy';
const bin = fileURLToPath(new URL('../bin/kitsuform.js', import.meta.url));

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

const directory = mkdtempSync(join(tmpdir(), 'kitsuform-live-'));
const name = `kitsuform-live-${randomBytes(4).toString('hex')}`;
let group;
try {
  group = await createGroup();
  await test(group);
} catch (error) {
  failures += 1;
  console.error(`The run stopped: ${clean(String(error?.stack ?? error))}`);
} finally {
  rmSync(directory, { recursive: true, force: true });
  if (group) await removeGroup(group);
}
console.log(`${checks} checks, ${failures} failed.`);
process.exit(failures === 0 ? 0 : 1);

function stop(message) {
  console.error(message);
  process.exit(1);
}

function clean(text) {
  return text.split(token).join('[token]');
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

async function createGroup() {
  const above = confirmed
    ? await api('GET', `/groups/${encodeURIComponent(confirmed)}`)
    : undefined;
  return api('POST', '/groups', {
    name,
    path: name,
    visibility: 'internal',
    ...(above ? { parent_id: above.id } : {}),
  });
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

/** Run the built CLI with JSON output. */
function cli(argv) {
  const run = spawnSync(process.execPath, [bin, ...argv, '--format', 'json'], {
    encoding: 'utf8',
    env: { ...process.env, KITSUFORM_HOST: host, KITSUFORM_TOKEN: token },
  });
  const output = clean(`${run.stdout}${run.stderr}`);
  if (`${run.stdout}${run.stderr}`.includes(token)) check('the output holds no token', false);
  let document;
  try {
    document = JSON.parse(run.stdout);
  } catch {
    throw new Error(`The CLI did not answer JSON (exit ${run.status}): ${output}`);
  }
  const result = document.groups?.[0]?.result;
  return { code: run.status, document, result, output };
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

function emptyPlan(what, file) {
  const run = cli(['plan', '--config', file]);
  check(
    what,
    run.code === 0 && run.result.changes.length === 0 && run.result.blocked.length === 0,
    run.output,
  );
}

function applies(what, file, options = []) {
  const run = cli(['apply', '--config', file, '--yes', ...options]);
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
  applies('a plan and apply after an interruption finish the tag rules', file);
  for (const project of [first, second]) {
    const tags = await api('GET', `/projects/${project}/protected_tags`);
    check(
      `project ${project} has no temporary tag rule left`,
      tags.map((tag) => tag.name).join() === 'v*' &&
        tags[0].create_access_levels[0].access_level === 30,
      JSON.stringify(tags),
    );
  }
  emptyPlan('the plan after the interruption is empty', file);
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

  const applied = applies('a first apply makes every key of every family', initial, [
    '--allow-destructive',
  ]);
  const keys = new Set(applied.result?.outcomes.map((outcome) => outcome.key));
  const equal = ALL_SETTINGS.map((setting) => setting.key).filter(
    (key) => !unavailable.includes(key) && !keys.has(key),
  );
  console.log(`Already as asked in a new project: ${equal.join(', ') || 'nothing'}.`);
  emptyPlan('the second plan is empty', initial);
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
  applies('every family is updated', revised);
  emptyPlan('the plan after the update is empty', revised);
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
  cli(['plan', '--config', third, '--out', planned]);
  await api('PUT', `/projects/${first}`, { merge_method: 'rebase_merge' });
  const before = await snapshot(ids);
  const stale = cli(['apply', '--config', third, '--plan', planned, '--yes']);
  check(
    'a saved plan is refused after GitLab changes',
    stale.code === 2 && stale.document.error?.code === 'plan.stale',
    stale.output,
  );
  check('the refused plan changed nothing', (await snapshot(ids)) === before);
  applies('the policy is applied again', revised);
  await interrupted(ids, revised);
  await changedWhileAsking(first, path, updated);
  applies('the policy is applied once more', revised);

  const removal = policy('removal.yml', path, {
    ...updated,
    labels: [{ name: 'feature', state: 'absent' }],
  });
  const kept = await snapshot(ids);
  const refused = cli(['apply', '--config', removal, '--yes']);
  check(
    'a destructive change is refused with --yes alone',
    refused.code === 4 && refused.result.outcomes.every((o) => o.status === 'blocked'),
    refused.output,
  );
  check('the refused removal changed nothing', (await snapshot(ids)) === kept);

  const typo = policy('typo.yml', path, { ...updated, merge: { metod: 'merge' } });
  const wrong = cli(['apply', '--config', typo, '--yes']);
  check('a policy typo is refused', wrong.code === 2, wrong.output);
  check('a policy typo changes nothing', (await snapshot(ids)) === kept);

  applies('a destructive change is made when allowed', removal, ['--allow-destructive']);
  emptyPlan('the last plan is empty', removal);
}
