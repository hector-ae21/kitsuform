import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { parse } from 'yaml';
import { plan } from './support/apply-world.js';
import { branch, label } from './support/fake-resources.js';
import { directory, fakeGitLab, run } from './support/harness.js';

const ODD = 'Line one\nline "two" # not a comment: ñ 中 ';

/** A made-up value in the form of a token, split so that no file holds one. */
const SECRET = ['glpat', 'abcdefgh12345678'].join('-');

async function world() {
  const fake = await fakeGitLab();
  const group = fake.group('g', { description: ODD, visibility: 'internal' });
  const subgroup = fake.group('g/s', { visibility: 'private', description: '123' });
  fake.member(group, fake.account('zed-person'), 30);
  const common = { visibility: 'private', topics: ['123', 'true'], merge_method: 'ff' };
  const one = fake.project('g/one', { ...common, description: ODD });
  const two = fake.project('g/two', { ...common, description: 'yes' });
  const odd = fake.project('g/s/three', {
    ...common,
    merge_method: 'merge',
    topics: [],
    description: SECRET,
    ci_config_path: 'https://user:word@example.org/ci.yml',
  });
  fake.project('g/old', { archived: true });
  for (const project of [one, two]) {
    const state = fake.of(project);
    state.branches.push(branch('main', 40, 30));
    state.tags.push({ name: 'v*', create_access_levels: [{ access_level: 40 }] });
    state.labels.push(label('bug', '#FF0000', 'Broken: "badly" #1'));
  }
  fake.of(odd).branches.push({
    ...branch('main', 40, 40),
    push_access_levels: [{ access_level: 40, user_id: 4 }],
  });
  return { fake, subgroup };
}

test('init writes a policy that asks for what GitLab holds', async () => {
  const { fake } = await world();
  const out = join(directory(), 'kitsuform.yml');
  const first = await run(['init', '--group', 'G', '--out', out], fake);
  assert.equal(first.code, 0, first.stderr);
  assert.equal(first.stdout, '');
  assert.match(first.stderr, /protected_branches "main": the file cannot express it/);
  assert.match(first.stderr, /general\.description: it looks like it holds a secret/);
  assert.match(first.stderr, /Members, shared groups/);

  const yaml = readFileSync(out, 'utf8');
  assert.ok(!yaml.includes(SECRET) && !yaml.includes('user:word'));
  assert.ok(!yaml.includes('zed-person'));
  const written = parse(yaml) as {
    groups: { g: Record<string, Record<string, Record<string, unknown>>> };
  };
  const { defaults, projects, subgroups, description } = written.groups.g;
  assert.equal(description, undefined);
  assert.equal(defaults?.['merge']?.['method'], 'ff');
  assert.deepEqual(defaults?.['general']?.['topics'], ['123', 'true']);
  assert.equal(projects?.['s/three']?.['merge']?.['method' as never], 'merge');
  assert.equal(projects?.['s/three']?.['protected_branches'], null);
  assert.equal(projects?.['s/three']?.['labels'], null);
  assert.ok(subgroups?.['s']);

  const after = await plan(fake, out);
  assert.equal(after.code, 0, after.stdout);
  assert.deepEqual(after.result.changes, []);
  assert.deepEqual(after.result.blocked, []);

  const again = await run(['init', '--group', 'g', '--out', out], fake);
  assert.equal(again.code, 2);
  assert.match(again.stderr, /already exists/);
  assert.equal(readFileSync(out, 'utf8'), yaml);
});

test('init without --out prints the policy and nothing else', async () => {
  const { fake } = await world();
  const { code, stdout } = await run(['init', '--group', 'g'], fake);
  assert.equal(code, 0);
  const document = parse(stdout) as { version: number };
  assert.equal(document.version, 1);
  assert.match(stdout, /^# Written by "kitsuform init"/);
});

test('init leaves out a list it may not read, and writes nothing on a failure', async () => {
  const { fake } = await world();
  fake.force = ({ path }) => (path.endsWith('/labels') ? { status: 403 } : undefined);
  const { code, stderr } = await run(['init', '--group', 'g'], fake);
  assert.equal(code, 0);
  assert.match(stderr, /labels: GitLab does not let the token list them/);

  const out = join(directory(), 'kitsuform.yml');
  fake.force = ({ path }) => (path.endsWith('/protected_tags') ? { status: 500 } : undefined);
  const failed = await run(['init', '--group', 'g', '--out', out], fake);
  assert.equal(failed.code, 5);
  assert.ok(!existsSync(out));
});

test('init writes deploy keys it can name, and says what it cannot', async () => {
  const fake = await fakeGitLab();
  fake.group('g', { default_branch_protection_defaults: {} });
  const project = fake.project('g/p', { merge_method: 'other', description: 'x'.repeat(2001) });
  const state = fake.of(project);
  state.keys.push(
    { id: 1, title: 'release', can_push: true },
    { id: 2, title: 'twice', can_push: true },
    { id: 3, title: 'twice', can_push: true },
  );
  const withKey = (name: string, key: number) => {
    const rule = branch(name, 0, 40);
    rule.push_access_levels.push({ access_level: 40, deploy_key_id: key });
    return rule;
  };
  state.branches.push(withKey('main', 1), withKey('other', 2), {
    ...branch('group-owned', 40, 40),
    inherited: true,
  });
  state.tags.push({ name: 'v*', create_access_levels: [{ access_level: 40, user_id: 2 }] });
  state.labels.push(label('a,b'), label('long', '#000000', 'x'.repeat(256)), label('ok'));

  const out = join(directory(), 'kitsuform.yml');
  const { code, stderr } = await run(['init', '--group', 'g', '--out', out], fake);
  assert.equal(code, 0, stderr);
  for (const what of [
    /protected_branches "other"/,
    /protected_tags "v\*"/,
    /labels "a,b"/,
    /labels "long"/,
    /merge\.method: the file cannot express it/,
    /general\.description: the file cannot express it/,
  ]) {
    assert.match(stderr, what);
  }
  assert.doesNotMatch(stderr, /group-owned/);
  const yaml = readFileSync(out, 'utf8');
  assert.match(yaml, /deploy_keys:\n\s+- release/);
  const after = await plan(fake, out);
  assert.equal(after.code, 0, after.stdout);

  const missing = join(directory(), 'nowhere', 'kitsuform.yml');
  const unwritable = await run(['init', '--group', 'g', '--out', missing], fake);
  assert.equal(unwritable.code, 2);
  assert.match(unwritable.stderr, /Cannot write/);
});
