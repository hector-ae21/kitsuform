import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const workspace = await mkdtemp(resolve(tmpdir(), 'kitsuform-package-'));

try {
  const metadata = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'));
  const readme = await readFile(resolve(root, 'README.md'), 'utf8');
  const quickStart = section(readme, '## Quick start', '## ');
  const configurations = fences(quickStart, 'yaml');
  if (configurations.length !== 1) throw new Error('Quick start must contain one YAML block');

  const [packed] = JSON.parse(
    runNpm(['pack', '--json', '--pack-destination', workspace, '--ignore-scripts'], root),
  );
  if (!packed?.filename || !Array.isArray(packed.files)) {
    throw new Error('npm pack returned no artifact');
  }

  const packagedPaths = packed.files.map(({ path }) => path).sort();
  const required = [
    'CHANGELOG.md',
    'LICENSE',
    'README.md',
    'bin/closed-pipe.js',
    'bin/kitsuform.js',
    'bin/refusal.js',
    'dist/index.d.ts',
    'dist/index.js',
    'package.json',
    'schema/config.schema.json',
    'schema/output.schema.json',
    'schema/plan.schema.json',
  ];
  for (const path of required) {
    if (!packagedPaths.includes(path)) throw new Error(`Packed package is missing ${path}`);
  }

  const forbidden = packagedPaths.filter(
    (path) =>
      /^(?:\.[^/]*|docs|scripts|src|test)(?:\/|$)/u.test(path) ||
      /(?:^|\/)[^/]+\.test\.(?:d\.ts|js|js\.map)$/u.test(path) ||
      /(?:^|\/)tsconfig(?:\.[^/]*)?\.json$/u.test(path),
  );
  if (forbidden.length > 0) {
    throw new Error(
      `Packed package contains private or development files: ${forbidden.join(', ')}`,
    );
  }

  const installRoot = resolve(workspace, 'install');
  runNpm(
    [
      'install',
      '--ignore-scripts',
      '--no-audit',
      '--no-fund',
      '--package-lock=false',
      '--prefix',
      installRoot,
      resolve(workspace, packed.filename),
    ],
    root,
  );

  const packageRoot = resolve(installRoot, 'node_modules', metadata.name);
  const policyPath = resolve(installRoot, 'kitsuform.yml');
  await writeFile(policyPath, configurations[0], 'utf8');
  const smokePath = resolve(installRoot, 'smoke.mjs');
  await writeFile(smokePath, smokeProgram(metadata.name, policyPath), 'utf8');
  run(process.execPath, [smokePath], installRoot);

  const cli = resolve(packageRoot, 'bin/kitsuform.js');
  const help = run(process.execPath, [cli, '--help'], installRoot);
  for (const command of fences(quickStart, 'bash').flatMap(commands)) {
    const words = command.split(/\s+/u).slice(1);
    const operation = words.slice(0, words[0] === 'config' || words[0] === 'inspect' ? 2 : 1);
    if (!help.includes(`kitsuform ${operation.join(' ')}`)) {
      throw new Error(`Packed CLI help does not expose README command: ${command}`);
    }
    for (const flag of words.filter((value) => value.startsWith('--'))) {
      if (!help.includes(flag))
        throw new Error(`Packed CLI help does not expose README flag: ${flag}`);
    }
  }
  if (run(process.execPath, [cli], installRoot) !== help) {
    throw new Error('Packed CLI without arguments does not print its help');
  }
  run(process.execPath, [cli, 'config', 'validate'], installRoot);

  console.log(
    `Verified ${metadata.name}@${metadata.version}: ${packagedPaths.length} files, clean install, import, CLI help and README policy.`,
  );
} finally {
  await rm(workspace, { recursive: true, force: true });
}

function smokeProgram(packageName, policyPath) {
  return `import assert from 'node:assert/strict';
import { loadConfig, planGroups } from ${JSON.stringify(packageName)};

const config = loadConfig(${JSON.stringify(policyPath)});
assert.equal(config.version, 1);
assert.ok(config.groups.length > 0);
assert.equal(typeof planGroups, 'function');
`;
}

function section(document, start, next) {
  const from = document.indexOf(start);
  if (from < 0) throw new Error(`README section is missing: ${start}`);
  const to = document.indexOf(`\n${next}`, from + start.length);
  return document.slice(from, to < 0 ? undefined : to);
}

function fences(document, language) {
  const marker = String.fromCharCode(96).repeat(3);
  return [
    ...document.matchAll(
      new RegExp(`${marker}${language}\\r?\\n([\\s\\S]*?)\\r?\\n${marker}`, 'gu'),
    ),
  ].map((match) => match[1]);
}

function commands(block) {
  return block
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter((line) => line.startsWith('kitsuform '));
}

function runNpm(args, cwd) {
  if (!process.env.npm_execpath) throw new Error('npm_execpath is unavailable');
  return run(process.execPath, [process.env.npm_execpath, ...args], cwd);
}

function run(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, encoding: 'utf8' });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} failed:\n${result.stderr || result.stdout}`);
  }
  return result.stdout;
}
