import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import { test } from 'node:test';
import { join } from 'node:path';
import { writeFileSync, readFileSync } from 'node:fs';
import { terminalAsk } from '../src/cli/terminal.js';
import { loadConfig } from '../src/config/load.js';
import { parseAddress } from '../src/gitlab/address.js';
import { createWriter } from '../src/gitlab/client.js';
import { sideOf } from '../src/resources/levels.js';
import { apply, defaults, endings, isWrite, plan, world } from './support/apply-world.js';
import { TOKEN } from './support/fake-gitlab.js';
import { branch, label } from './support/fake-resources.js';
import { directory, fakeGitLab, run } from './support/harness.js';

test('list entries are checked for what their state needs', () => {
  const problem = (lines: string): string => {
    try {
      loadConfig(defaults(lines));
    } catch (error) {
      return (error as Error).message;
    }
    return assert.fail(`${lines} was accepted`);
  };
  const cases: [string, RegExp][] = [
    ['labels: [{color: red}]', /needs "name"/],
    ['labels: [{name: a}]', /needs "color"/],
    ['labels: [{name: "a,b", color: red}]', /without commas/],
    ['labels: [{name: a, color: cyan}]', /CSS color name/],
    ['labels: [{name: a, state: absent, color: red}]', /takes only "name"/],
    ['labels: [{name: a, color: red}, {name: b, color: red, renamed_from: a}]', /"a" twice/],
    ['labels: [x]', /must be a mapping/],
    ['protected_tags: [{name: a}]', /needs "create"/],
    ['protected_branches: {name: a}', /must be a list/],
  ];
  for (const [lines, expected] of cases) assert.match(problem(lines), expected, lines);
});

test('a later layer replaces a list, and null removes it', async () => {
  const { fake } = await world();
  const config = join(
    directory({
      'kitsuform.yml': `version: 1
groups:
  g:
    defaults:
      labels: [{name: a, color: red}]
    projects:
      p: {labels: null}
`,
    }),
    'kitsuform.yml',
  );
  assert.equal((await plan(fake, config)).result.changes.length, 0);
});

test('the writer sends each request once and reports what happened', async () => {
  const fake = await fakeGitLab();
  const writer = createWriter({ address: parseAddress(fake.url, 'a test'), token: TOKEN });
  fake.force = ({ method }) => (method === 'PATCH' ? { status: 200, body: {} } : undefined);
  await writer.patch('/x', {});
  fake.force = () => ({ status: 204 });
  await writer.delete('/x');
  fake.force = () => ({ status: 200, body: 'not json' });
  await assert.rejects(writer.post('/x', {}), /not JSON/);
  assert.equal(fake.requests.length, 3);

  const closed = createWriter({
    address: parseAddress('http://127.0.0.1:1', 'a test'),
    token: TOKEN,
  });
  await assert.rejects(closed.put('/x', {}), /could not be reached/);
});

test('an access entry of an unknown kind is not sent back', () => {
  assert.equal(sideOf([{}]).other, true);
  assert.equal(sideOf(undefined).other, true);
});

test('a write that cannot be read back is a failure', async () => {
  const { fake } = await world();
  let written = false;
  fake.force = (request) => {
    written ||= isWrite(request);
    return written && request.method === 'GET' ? { status: 403 } : undefined;
  };
  const result = await apply(fake, defaults('merge: {method: ff}'));
  assert.equal(result.code, 5);
  assert.deepEqual(endings(result.outcomes), ['merge.method failed verify.unreadable']);
});

test('a family that fails half way settles by reading again', async () => {
  const { fake, state } = await world();
  state.tags.push({ name: 'v*', create_access_levels: [{ access_level: 40 }] });
  let reads = 0;
  fake.force = ({ method, path }) => {
    if (method !== 'GET' || !path.endsWith('/protected_tags')) return undefined;
    reads += 1;
    return reads === 3 ? { status: 403 } : undefined;
  };
  const result = await apply(fake, defaults('protected_tags: [{name: "v*", create: developers}]'));
  assert.deepEqual(endings(result.outcomes), ['protected_tags.v* failed gitlab.forbidden']);
});

test('labels of a group that cannot be read still block the change', async () => {
  const { fake } = await world();
  fake.groupLabels.set('g', [label('shared')]);
  fake.force = ({ path }) => (/^\/groups\/\d+\/labels/.test(path) ? { status: 403 } : undefined);
  const { result } = await plan(fake, defaults('labels: [{name: shared, color: red}]'));
  assert.match(result.blocked[0]!.reason, /a group above/);
});

test('an answer that is not what GitLab sends is an error, not a change', async () => {
  const { fake } = await world();
  fake.force = ({ path }) => (path.endsWith('/labels') ? { status: 200, body: ['x'] } : undefined);
  const odd = await plan(fake, defaults('labels: [{name: a, color: red}]'));
  assert.equal(odd.code, 5);

  fake.force = ({ path }) =>
    /^\/groups\/\d+\/projects$/.test(path)
      ? { status: 200, body: [{ id: 1, path_with_namespace: 'other/p' }] }
      : undefined;
  const outside = await plan(fake, defaults('merge: {method: ff}'));
  assert.match(outside.stdout, /outside the group/);
});

test('a branch removal GitLab refuses is reported', async () => {
  const { fake, state } = await world();
  state.branches.push(branch('main', 40, 40));
  fake.force = ({ method }) => (method === 'DELETE' ? { status: 403 } : undefined);
  const result = await apply(fake, defaults('protected_branches: [{name: main, state: absent}]'));
  assert.equal(result.code, 3);
});

test('a saved plan is checked all the way down', async () => {
  const { fake } = await world();
  const config = defaults('merge: {method: ff}');
  const file = join(directory(), 'plan.json');
  await run(['plan', '--config', config, '--out', file], fake);
  const good = readFileSync(file, 'utf8');
  for (const edit of [
    (plan: Record<string, any>) => delete plan['userId'],
    (plan: Record<string, any>) => (plan['userId'] = 'x'),
    (plan: Record<string, any>) => (plan['schemaVersion'] = 2),
    (plan: Record<string, any>) => (plan['groups'] = [{}]),
    (plan: Record<string, any>) => (plan['groups'][0].changes[0].risk = 'none'),
    (plan: Record<string, any>) => (plan['sources'] = 'x'),
  ]) {
    const changed = JSON.parse(good) as Record<string, any>;
    edit(changed);
    writeFileSync(file, JSON.stringify(changed));
    const result = await apply(fake, config, ['--plan', file, '--yes']);
    assert.equal(result.document.error?.code, 'plan.invalid', edit.toString());
  }
  const nowhere = join(directory(), 'no', 'plan.json');
  const unwritable = await run(['plan', '--config', config, '--out', nowhere], fake);
  assert.match(unwritable.stderr, /can be written/);
});

test('questions are only asked at a terminal', async () => {
  const stdin = Object.getOwnPropertyDescriptor(process, 'stdin')!;
  const stderr = Object.getOwnPropertyDescriptor(process, 'stderr')!;
  const use = (input: PassThrough, output: PassThrough) => {
    Object.defineProperty(process, 'stdin', { configurable: true, value: input });
    Object.defineProperty(process, 'stderr', { configurable: true, value: output });
  };
  try {
    const plain = new PassThrough();
    use(plain, new PassThrough());
    assert.equal(terminalAsk().ask, undefined);

    const terminal = () => Object.assign(new PassThrough(), { isTTY: true });
    const input = terminal();
    use(input, terminal());
    const answered = terminalAsk().ask!('Apply? ');
    input.write('yes\n');
    assert.equal(await answered, 'yes');

    const ended = terminal();
    use(ended, terminal());
    const cut = terminalAsk().ask!('Apply? ');
    ended.end();
    await assert.rejects(cut);

    const interrupted = terminal();
    use(interrupted, terminal());
    const stopped = terminalAsk().ask!('Apply? ');
    interrupted.write('\u0003');
    await assert.rejects(stopped);
  } finally {
    Object.defineProperty(process, 'stdin', stdin);
    Object.defineProperty(process, 'stderr', stderr);
  }
});

test('a rule that does not end as asked says what GitLab holds', async () => {
  const { fake, state } = await world();
  const main = branch('main', 30, 40);
  main.push_access_levels.push({ access_level: 40 }, { access_level: 40, deploy_key_id: 2 });
  state.branches.push(main);
  state.keys.push({ id: 2, title: 'deploy', can_push: true });
  fake.ignore = () => true;
  const file = defaults('protected_branches: [{name: main, push: administrators}]');
  const planned = await plan(fake, file);
  assert.equal(
    (planned.result.changes[0]!.from as { push: string }).push,
    'developers + maintainers',
  );
  const result = await apply(fake, file);
  assert.match(result.outcomes[0]!.reason!, /#2/);
});
