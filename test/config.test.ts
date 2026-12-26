import assert from 'node:assert/strict';
import { symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { loadConfig, readPolicy } from '../src/config/load.js';
import { isExcluded, resolvePolicy } from '../src/config/resolve.js';
import { directory, policy } from './support/harness.js';

/** The message of the failure that loading a file gives. */
function problem(path: string): string {
  try {
    loadConfig(path);
  } catch (error) {
    return (error as Error).message;
  }
  assert.fail('the policy was accepted');
}

const inFile = (content: string): string => problem(policy(content));

test('an unknown key names its line and the closest key', () => {
  const message = inFile(
    'version: 1\ngroups:\n  g:\n    defaults:\n      merge:\n        squahs: never\n',
  );
  assert.match(message, /kitsuform\.yml:6: unknown key "squahs" in "groups\.g\.defaults\.merge"/);
  assert.match(message, /Did you mean "squash"\?/);
  assert.match(inFile('version: 1\ngroup: {}\n'), /Did you mean "groups"\?/);
});

test('wrong values and types say what is accepted without repeating them', () => {
  const message = inFile(`version: 2
groups:
  g:
    audit: { max_topics: many }
    exclude: sandbox
    defaults:
      general: { visibility: secret, topics: [1], description: 5, default_branch: "" }
      ci: { git_depth: 5000, public_jobs: "yes" }
      features: { wiki: public }
      merge:
    projects:
      /x: {}
      y:
  h: []
`);
  for (const expected of [
    '"version" must be 1',
    'max_topics" must be a whole number from 0 to 1000',
    'exclude" must be a list of texts',
    'visibility" must be one of private, internal, public',
    'topics" must be a list of texts',
    'description" must be text of at most 2000 characters',
    'default_branch" must be non-empty text',
    'git_depth" must be a whole number from 0 to 1000',
    'public_jobs" must be true or false',
    'wiki" must be one of disabled, private, enabled',
    'merge" must be a mapping',
    'needs a name without "/"',
    'y" must be a mapping',
    'groups.h" must be a mapping',
  ]) {
    assert.ok(message.includes(expected), `${expected}\n${message}`);
  }
  assert.ok(!message.includes('secret'));
});

test('duplicates, broken YAML and several documents are refused without quoting', () => {
  assert.match(inFile('version: 1\nversion: 1\n'), /:2: a mapping has the same key twice/);
  const cased = inFile('version: 1\ngroups:\n  g:\n    projects:\n      A: {}\n      a: {}\n');
  assert.match(cased, /declares both "A" and "a"/);
  assert.match(inFile('version: 1\ngroups: {g: {}, G: {}}\n'), /declares both "g" and "G"/);
  const broken = inFile('version: 1\nhost: "s3cr3t\n');
  assert.ok(!broken.includes('s3cr3t'));
  assert.match(inFile('version: 1\n---\nversion: 1\n'), /more than one document/);
  assert.match(inFile('version: 1\nhost: !env x\n'), /tag cannot be resolved/);
  const bomb = `a: &a [x, x, x]\nb: &b [*a, *a, *a, *a, *a, *a, *a, *a, *a, *a]\nc: &c [*b, *b, *b, *b, *b, *b, *b, *b, *b, *b]\nd: [*c, *c, *c, *c, *c, *c, *c, *c, *c, *c]\n`;
  assert.match(inFile(bomb), /cannot be turned into data/);
});

test('cross checks: version, types, nested groups, no group, host', () => {
  assert.match(inFile('groups: {g: {}}\n'), /"version" is missing/);
  assert.match(inFile('version: 1\n'), /declares no group/);
  assert.match(
    inFile('version: 1\ngroups:\n  g:\n    projects:\n      p: {type: servce}\n'),
    /:5: the type "servce" of "p" is not defined\. Types of the group: none/,
  );
  assert.match(inFile('version: 1\ngroups:\n  a: {}\n  A/b: {}\n'), /"A\/b" is inside "a"/);
  assert.match(inFile('version: 1\nhost: ftp://x\ngroups: {g: {}}\n'), /must use https/);
  assert.match(problem(join(directory(), 'missing.yml')), /Cannot read/);
});

test('anything shaped like a token is refused and not repeated', () => {
  for (const prefix of ['glpat', 'gldt', 'glrt', 'glcbt', 'glptt', 'glsoat', 'glft']) {
    const value = `${prefix}-abcdefghij1234567890`;
    for (const content of [
      `version: 1\n# ${value}\n`,
      `version: 1\ngroups:\n  g:\n    defaults:\n      general: {description: ${value}}\n`,
      `version: 1\n${value}: x\n`,
    ]) {
      const message = inFile(content);
      assert.match(message, /looks like a GitLab token/);
      assert.ok(!message.includes(value));
    }
  }
});

test('imports merge first to last, with the importing file on top', () => {
  const root = directory({
    'kitsuform.yml': `version: 1
imports: [presets/a.yml, presets/b.yml]
groups:
  Team:
    defaults:
      merge: {method: ff, squash: null}
`,
    'presets/a.yml': `version: 1
imports: [c.yml]
groups:
  team:
    exclude: [a]
    defaults:
      merge: {method: merge, squash: always}
      general: {topics: [x]}
`,
    'presets/b.yml': `version: 1
groups:
  team:
    exclude: [b]
    types:
      s: {ci: {timeout: 600}}
    projects:
      P: {type: s, general: {topics: [y]}}
`,
    'presets/c.yml': 'version: 1\nhost: https://gitlab.com\n',
  });
  const config = readPolicy(join(root, 'kitsuform.yml'));
  const [group] = config.groups;
  assert.equal(config.groups.length, 1);
  assert.equal(group?.path, 'Team');
  assert.deepEqual(group?.exclude, ['b']);
  assert.deepEqual(config.hosts, ['https://gitlab.com']);
  const resolved = resolvePolicy(group!, 'p');
  assert.deepEqual(Object.fromEntries(resolved.settings), {
    'merge.method': 'ff',
    'general.topics': ['y'],
    'ci.timeout': 600,
  });
  assert.equal(resolved.type, 's');
  assert.equal(resolved.manage, true);
});

test('imports cannot cycle, leave the directory or be missing', () => {
  const root = directory({
    'in/kitsuform.yml': 'version: 1\nimports: [a.yml, ../out.yml, gone.yml, no/dir.yml]\n',
    'in/a.yml': 'version: 1\nimports: [kitsuform.yml]\n',
    'out.yml': 'version: 1\n',
    'elsewhere/x.yml': 'version: 1\n',
  });
  const message = problem(join(root, 'in/kitsuform.yml'));
  assert.match(message, /kitsuform\.yml: imports itself through a cycle/);
  assert.match(message, /import "\.\.\/out\.yml" must be a relative path inside/);
  assert.match(message, /gone\.yml: cannot be read/);
  assert.match(message, /no\/dir\.yml: cannot be read/);

  const absolute = join(root, 'out.yml').replaceAll('\\', '/');
  writeFileSync(join(root, 'in/kitsuform.yml'), `version: 1\nimports: ["${absolute}"]\n`);
  assert.match(problem(join(root, 'in/kitsuform.yml')), /must be a relative path inside/);

  symlinkSync(join(root, 'elsewhere'), join(root, 'in/link'), 'junction');
  writeFileSync(join(root, 'in/kitsuform.yml'), 'version: 1\nimports: [link/x.yml]\n');
  assert.match(problem(join(root, 'in/kitsuform.yml')), /"link\/x\.yml" must be a relative path/);
});

test('large files and directories are refused', () => {
  assert.match(inFile(`version: 1\n#${'x'.repeat(1024 * 1024)}\n`), /larger than 1 MB/);
  const root = directory({
    'kitsuform.yml': 'version: 1\nimports: [sub]\n',
    'sub/x.yml': '',
  });
  assert.match(problem(join(root, 'kitsuform.yml')), /sub: is not a file/);
});

test('exclude patterns', () => {
  assert.ok(isExcluded(['sandbox/*'], 'Sandbox/a'));
  assert.ok(!isExcluded(['sandbox/*'], 'sandbox/a/b'));
  assert.ok(isExcluded(['sandbox/**'], 'sandbox/a/b'));
  assert.ok(isExcluded(['**/old-*'], 'old-api'));
  assert.ok(isExcluded(['**/old-*'], 'a/b/old-api'));
  assert.ok(!isExcluded(['legacy/old.api'], 'legacy/oldxapi'));
  assert.ok(!isExcluded([], 'x'));
});
