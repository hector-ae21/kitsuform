import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { Ajv } from 'ajv';
import { loadConfig } from '../src/config/load.js';
import { configSchema } from '../src/config/schema.js';
import { parseAddress } from '../src/gitlab/address.js';
import { createClient, createWriter } from '../src/gitlab/client.js';
import { apply, defaults, endings, isWrite, plan, world, writes } from './support/apply-world.js';
import { TOKEN } from './support/fake-gitlab.js';
import { access, branch, label } from './support/fake-resources.js';
import type { Tag } from './support/fake-resources.js';
import { directory, fakeGitLab, run } from './support/harness.js';

const rule = (name: string, level: number): Tag => ({ name, create_access_levels: access(level) });

/** Apply after GitLab changes while the question is open. */
const applyWhile = (
  fake: Awaited<ReturnType<typeof world>>['fake'],
  file: string,
  meanwhile: () => void,
) =>
  apply(fake, file, [], {
    ask: async () => {
      meanwhile();
      return 'y';
    },
  });

test('a name that would change the address is refused, and nothing is sent', async () => {
  const fake = await fakeGitLab();
  const options = { address: parseAddress(fake.url, 'a test'), token: TOKEN };
  const writer = createWriter(options);
  for (const name of ['.', '..', '%2e%2e']) {
    const path = `/projects/5/protected_tags/${name}`;
    await assert.rejects(writer.delete(path), /another address/, name);
    await assert.rejects(createClient(options).get(path), /another address/, name);
  }
  assert.equal(fake.requests.length, 0);

  const validate = new Ajv({ allowUnionTypes: true }).compile(configSchema());
  for (const name of ['.', '..']) {
    for (const lines of [
      `protected_branches: [{name: "${name}", state: absent}]`,
      `protected_tags: [{name: "${name}", state: absent}]`,
      `labels: [{name: "${name}", color: red}]`,
      `labels: [{name: a, color: red, renamed_from: "${name}"}]`,
    ]) {
      assert.throws(() => loadConfig(defaults(lines)), /not "\." or "\.\."/, lines);
    }
    const document = {
      version: 1,
      groups: { g: { defaults: { protected_tags: [{ name, state: 'absent' }] } } },
    };
    assert.equal(validate(document), false);
  }
});

test('a removal waits until everything else of its family was applied', async () => {
  for (const [lines, family] of [
    [
      'protected_branches: [{name: old, state: absent}, {name: new, push: developers, merge: developers}]',
      'protected_branches',
    ],
    [
      'protected_tags: [{name: old, state: absent}, {name: new, create: developers}]',
      'protected_tags',
    ],
  ] as const) {
    const { fake, state } = await world();
    state.branches.push(branch('old', 40, 40));
    state.tags.push(rule('old', 40));
    const file = defaults(lines);
    const planned = await plan(fake, file);
    assert.deepEqual(
      planned.result.changes.map((change) => change.action),
      ['create', 'delete'],
    );
    fake.force = ({ method }) => (method === 'POST' ? { status: 422 } : undefined);
    const failed = await apply(fake, file);
    assert.deepEqual(endings(failed.outcomes), [
      `${family}.new failed gitlab.invalid`,
      `${family}.old blocked blocked.prerequisite`,
    ]);
    assert.ok(!fake.requests.some((request) => request.method === 'DELETE'));
  }

  const { fake, state } = await world();
  state.branches.push(branch('old', 40, 40));
  const incomplete = defaults(
    'protected_branches: [{name: old, state: absent}, {name: new, push: developers}]',
  );
  assert.deepEqual(endings((await apply(fake, incomplete)).outcomes), [
    'protected_branches.new blocked incomplete.rule',
    'protected_branches.old blocked blocked.prerequisite',
  ]);
});

test('a user beside the asked roles is not what was asked', async () => {
  const file = defaults('protected_branches: [{name: main, push: maintainers}]');
  const user = { access_level: 40, user_id: 9 };

  const held = await world();
  held.state.branches.push(branch('main', 40, 40));
  held.state.branches[0]!.push_access_levels.push(user);
  const planned = await plan(held.fake, file);
  assert.equal(planned.result.blocked[0]?.code, 'conflict.access-levels');

  const late = await world();
  late.state.branches.push(branch('main', 30, 40));
  late.fake.lose = (request) => {
    if (isWrite(request)) late.state.branches[0]!.push_access_levels.push(user);
    return undefined;
  };
  const result = await apply(late.fake, file);
  assert.deepEqual(endings(result.outcomes), ['protected_branches.main failed verify.mismatch']);
});

test('the temporary rule stays when nobody knows whether the original goes', async () => {
  const { fake, state } = await world();
  state.tags.push(rule('v*', 40));
  fake.force = ({ method }) => (method === 'DELETE' ? { status: 500 } : undefined);
  const file = defaults('protected_tags: [{name: "v*", create: developers}]');
  const result = await apply(fake, file);
  assert.equal(result.outcomes[0]?.status, 'failed');
  state.tags.splice(0, 1);
  assert.deepEqual(state.tags, [rule('v**', 0)]);
});

test('what changed while the question was open is not written', async () => {
  const branches = await world();
  branches.state.branches.push(branch('main', 30, 30));
  const file = defaults(`merge: {method: ff}
protected_branches: [{name: main, push: maintainers}]`);
  const moved = await applyWhile(branches.fake, file, () => {
    branches.state.branches[0]!.merge_access_levels = access(0);
  });
  assert.equal(moved.code, 4);
  assert.deepEqual(endings(moved.outcomes), [
    'merge.method applied',
    'protected_branches.main blocked conflict.changed',
  ]);
  assert.deepEqual(branches.state.branches[0]!.merge_access_levels, access(0));
  assert.match(moved.outcomes[1]!.reason!, /Plan again/);

  for (const entry of ['{name: "v*", create: developers}', '{name: "v*", state: absent}']) {
    const tags = await world();
    tags.state.tags.push(rule('v*', 40));
    const joined = await applyWhile(tags.fake, defaults(`protected_tags: [${entry}]`), () => {
      tags.state.tags[0]!.create_access_levels.push({ access_level: 30, user_id: 2 });
    });
    assert.deepEqual(endings(joined.outcomes), ['protected_tags.v* blocked conflict.changed']);
    assert.equal(writes(tags.fake).length, 0, entry);
  }
});

test('a label must still be the same one, and what cannot be read is not written', async () => {
  const file = defaults('labels: [{name: old, state: absent}, {name: a, color: red}]');
  const options = ['--yes', '--allow-destructive'];
  const meanwhile: ((labels: ReturnType<typeof label>[]) => void)[] = [
    (labels) => (labels[0]!.name = 'renamed'),
    (labels) => labels.splice(0, 1, label('old')),
  ];
  for (const change of meanwhile) {
    const { fake, state } = await world();
    state.labels.push(label('old'));
    let reads = 0;
    fake.force = ({ path }) => {
      if (path.endsWith('/labels') && (reads += 1) === 2) change(state.labels);
      return undefined;
    };
    const result = await apply(fake, file, options);
    assert.ok(endings(result.outcomes).includes('labels.old blocked conflict.changed'));
    assert.ok(endings(result.outcomes).includes('labels.a applied'));
    assert.equal(state.labels.length, 2);
  }

  const renamed = await world();
  renamed.state.labels.push(label('bug'));
  const to = defaults('labels: [{name: defect, color: red, renamed_from: bug}]');
  const result = await applyWhile(renamed.fake, to, () => {
    renamed.state.labels[0]!.name = 'other';
  });
  assert.deepEqual(endings(result.outcomes), ['labels.defect blocked conflict.changed']);

  const unreadable = await world();
  const denied = await applyWhile(unreadable.fake, defaults('merge: {method: ff}'), () => {
    unreadable.fake.force = ({ path }) =>
      /^\/projects\/\d+$/.test(path) ? { status: 403 } : undefined;
  });
  assert.deepEqual(endings(denied.outcomes), ['merge.method blocked gitlab.forbidden']);
  assert.equal(writes(unreadable.fake).length, 0);
});

test('JSON output holds no raw control or bidirectional character', async () => {
  const description = 'a\u007f\u009b\u061c\u200e\u2028\u2029\u202e\u2066\ufeff\u{e0001}b';
  const { fake } = await world({ description });
  const file = defaults('general: {description: x}');
  const result = await run(['plan', '--config', file, '--format', 'json'], fake);
  assert.doesNotMatch(
    result.stdout,
    /[\u007f-\u009f\u061c\u200e\u2028-\u202e\u2066\ufeff]|\u{e0001}/u,
  );
  const document = JSON.parse(result.stdout);
  assert.equal(document.groups[0].result.changes[0].from, description);
});

test('a plan that would hold the token is not saved', async () => {
  const { fake } = await world({ description: `left here: ${TOKEN}` });
  const file = join(directory(), 'plan.json');
  const config = defaults('general: {description: x}');
  const result = await run(['plan', '--config', config, '--out', file], fake);
  assert.equal(result.code, 2);
  assert.match(result.stderr, /contains the token/);
  assert.throws(() => statSync(file));
});

test('a saved plan is refused when what is blocked differs', async () => {
  const { fake, state } = await world();
  const file = join(directory(), 'plan.json');
  const config = defaults(`merge: {method: ff}
protected_branches: [{name: new, push: developers}]`);
  await run(['plan', '--config', config, '--out', file], fake);
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).groups[0].blocked.length, 1);
  state.branches.push(branch('new', 30, 40));
  const result = await apply(fake, config, ['--plan', file, '--yes']);
  assert.equal(result.document.error?.code, 'plan.stale');
  assert.equal(writes(fake).length, 0);
});

test('the plan is shown where the question is asked, with the instance', async () => {
  const file = defaults('merge: {method: ff}');
  const argv = ['apply', '--config', file];
  const { fake } = await world();
  const asked: string[] = [];
  const answered = await run(argv, fake, {
    ask: async (question) => {
      asked.push(question);
      return 'y';
    },
  });
  assert.match(answered.stderr, /merge\.method: "merge" -> "ff"/);
  assert.doesNotMatch(answered.stdout, /->/);
  assert.ok(asked[0]!.includes(fake.url), asked[0]);

  const unasked = await run([...argv, '--yes'], (await world()).fake);
  assert.match(unasked.stdout, /->/);
  assert.doesNotMatch(unasked.stderr, /->/);
});

test('a new rule that lets through more than a wildcard rule is sensitive', async () => {
  const { fake, state } = await world();
  state.branches.push(branch('release/*', 0, 40), branch('plain', 0, 0));
  state.tags.push(rule('v*', 40), rule('plain', 0));
  const file = defaults(`protected_branches:
  - {name: release/1, push: developers, merge: maintainers}
  - {name: release/2, push: no one, merge: maintainers}
  - {name: forced, push: no one, merge: no one, allow_force_push: true}
  - {name: hot*, push: no one, merge: developers}
  - {name: quiet, push: no one, merge: maintainers}
protected_tags:
  - {name: v1, create: developers}
  - {name: v2, create: maintainers}`);
  const { result } = await plan(fake, file);
  assert.deepEqual(
    result.changes.map(({ key, risk }) => [key.split('.')[1], risk]),
    [
      ['release/1', 'sensitive'],
      ['release/2', 'normal'],
      ['forced', 'sensitive'],
      ['hot*', 'sensitive'],
      ['quiet', 'normal'],
      ['v1', 'sensitive'],
      ['v2', 'normal'],
    ],
  );
});

test('no longer keeping the latest artifacts is destructive', async () => {
  const { fake } = await world({ keep_latest_artifact: true });
  const file = defaults('ci: {keep_latest_artifact: false}');
  assert.equal((await plan(fake, file)).result.changes[0]?.risk, 'destructive');
  assert.equal((await apply(fake, file)).code, 4);
  assert.equal(writes(fake).length, 0);
});
