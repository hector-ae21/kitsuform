/** Reading a policy and everything it imports. */

import { createHash } from 'node:crypto';
import { realpathSync, statSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { KitsuformError } from '../errors.js';
import { readCapped } from '../files.js';
import { parseAddress } from '../gitlab/address.js';
import { printable, quote } from '../report/format.js';
import type {
  Config,
  GroupConfig,
  LoadedConfig,
  PolicyLayer,
  ProjectDeclaration,
  SubgroupDeclaration,
} from '../types/index.js';
import { tokenLine } from './credential-scan.js';
import { mergeByShape } from './merge.js';
import { resolvePolicy } from './resolve.js';
import { ACCESS_FIELDS, FILE_SHAPE, PROJECT_FIELDS } from './shape.js';
import { isMapping, validate } from './validate.js';
import { readYaml } from './yaml.js';
import type { YamlFile } from './yaml.js';

const MAX_BYTES = 1024 * 1024;
const MAX_FILES = 100;

/** One file that was read. */
interface Source {
  readonly name: string;
  readonly yaml: YamlFile;
  /** Path relative to the root, and the digest of the content. */
  readonly file: string;
  readonly sha256: string;
}

/** What is collected while the files are read. */
interface Loading {
  /** The directory no import may leave. */
  readonly root: string;
  /** In merge order: what a file imports comes before it. */
  readonly sources: Source[];
  readonly problems: string[];
  reads: number;
  /** `YYYY-MM-DD`: no access may expire before it. */
  readonly today: string;
}

/**
 * Load a policy file with its imports.
 *
 * @param path - The entry file.
 * @throws KitsuformError listing every problem of every file.
 */
export function loadConfig(path: string): Config {
  return readPolicy(path);
}

/**
 * The same, with what only Kitsuform uses.
 *
 * @param now - Milliseconds since the epoch, to refuse dates that have passed.
 */
export function readPolicy(path: string, now = Date.now()): LoadedConfig {
  const entry = resolve(path);
  let root: string;
  try {
    root = realpathSync(dirname(entry));
    statSync(entry);
  } catch {
    throw new KitsuformError(
      `Cannot read ${quote(path)}. Create it, or pass --config <file>.`,
      'config.unreadable',
    );
  }
  const today = new Date(now).toISOString().slice(0, 10);
  const loading: Loading = { root, sources: [], problems: [], reads: 0, today };
  read(loading, entry, path, []);
  refuseIfAny(loading.problems);

  const merged = loading.sources.reduce<unknown>(
    (base, source) => mergeByShape(FILE_SHAPE, base, source.yaml.value),
    {},
  ) as Record<string, unknown>;
  const hosts = loading.sources.flatMap(({ yaml }) => {
    const host = (yaml.value as Record<string, unknown>)['host'];
    return typeof host === 'string' ? [host] : [];
  });
  for (const host of hosts) parseAddress(host, 'the "host" key of the policy');

  const groups = Object.entries((merged['groups'] ?? {}) as Record<string, unknown>).map(
    ([name, group]) => groupOf(name, group as Record<string, unknown>),
  );
  const where = locator(loading.sources, path);
  refuseIfAny(crossProblems(groups, where, path));
  const sources = loading.sources.map(({ file, sha256 }) => ({ file, sha256 }));
  return { version: 1, path, hosts, groups, sources, where } as unknown as LoadedConfig;
}

function refuseIfAny(problems: readonly string[]): void {
  if (problems.length === 0) return;
  const listed = problems.map((item) => `  ${item}`).join('\n');
  throw new KitsuformError(
    `The policy has ${problems.length} problem(s):\n${listed}`,
    'config.invalid',
  );
}

/** Read one file and, first, what it imports. */
function read(loading: Loading, file: string, name: string, chain: readonly string[]): void {
  const shown = printable(name);
  const refuse = (message: string): void => {
    loading.problems.push(`${shown}: ${message}`);
  };

  loading.reads += 1;
  if (loading.reads > MAX_FILES)
    return refuse(`more than ${MAX_FILES} imports. Import fewer files`);

  let real: string;
  let raw: string;
  try {
    real = realpathSync(file);
    const content = readCapped(real, MAX_BYTES);
    if ('refusal' in content) {
      return refuse(`${content.refusal}. Split it with "imports"`);
    }
    raw = content.text;
  } catch {
    return refuse('cannot be read. Check that it exists');
  }
  if (chain.includes(real)) return refuse('imports itself through a cycle. Remove one import');

  const secret = tokenLine(raw);
  if (secret !== undefined) {
    loading.problems.push(
      `${shown}:${secret}: something here looks like a GitLab token. Remove it, and revoke it if it is real`,
    );
    return;
  }

  const yaml = readYaml(raw);
  if (yaml.problems.length > 0) {
    loading.problems.push(...yaml.problems.map((problem) => `${shown}:${problem}`));
    return;
  }
  const problems = validate(FILE_SHAPE, yaml.value, [], loading.today);
  if (isMapping(yaml.value) && !Object.hasOwn(yaml.value, 'version')) {
    problems.push({ path: [], message: '"version" is missing. Add "version: 1"' });
  }
  loading.problems.push(
    ...problems.map(({ path, message }) => `${shown}:${yaml.lineOf(path)}: ${message}`),
  );

  const imports = isMapping(yaml.value) ? yaml.value['imports'] : undefined;
  if (Array.isArray(imports)) {
    for (const [index, item] of imports.entries()) {
      if (typeof item !== 'string' || item === '') continue;
      const target = resolve(dirname(file), item);
      if (isAbsolute(item) || escapes(loading.root, target)) {
        const line = yaml.lineOf(['imports', String(index)]);
        loading.problems.push(
          `${shown}:${line}: the import ${quote(item)} must be a relative path inside the directory of the entry file`,
        );
        continue;
      }
      read(loading, target, item, [...chain, real]);
    }
  }
  loading.sources.push({
    name: shown,
    yaml,
    file: relative(loading.root, real).replaceAll('\\', '/'),
    sha256: createHash('sha256').update(raw).digest('hex'),
  });
}

/** Where a path leads once links are followed, as far as it exists. */
function realOf(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    const parent = dirname(path);
    return parent === path ? path : join(realOf(parent), basename(path));
  }
}

/** Whether a path, or what a link there leads to, is outside the directory. */
function escapes(root: string, target: string): boolean {
  const way = relative(root, realOf(target));
  return way === '..' || way.startsWith(`..${sep}`) || isAbsolute(way);
}

/** Build the typed form of a group from data that already has its shape. */
function groupOf(path: string, group: Record<string, unknown>): GroupConfig {
  const projects = Object.entries((group['projects'] ?? {}) as Record<string, object>).map(
    ([name, entry]): [string, ProjectDeclaration] => {
      const { type, manage } = entry as { type?: string; manage?: boolean };
      const policy = Object.fromEntries(
        Object.entries(entry).filter(([key]) => !Object.hasOwn(PROJECT_FIELDS, key)),
      ) as PolicyLayer;
      return [
        name.toLowerCase(),
        { path: name, ...(type === undefined ? {} : { type }), manage: manage ?? true, policy },
      ];
    },
  );
  const subgroups = Object.entries((group['subgroups'] ?? {}) as Record<string, object>).map(
    ([name, entry]): [string, SubgroupDeclaration] => [
      name.toLowerCase(),
      { path: name, policy: entry as PolicyLayer },
    ],
  );
  const own = Object.fromEntries(
    Object.entries(group).filter(
      ([key]) =>
        ['settings', 'variables', 'webhooks'].includes(key) || Object.hasOwn(ACCESS_FIELDS, key),
    ),
  );
  return {
    path,
    own,
    subgroups: new Map(subgroups),
    audit: (group['audit'] ?? {}) as GroupConfig['audit'],
    exclude: (group['exclude'] ?? []) as string[],
    defaults: (group['defaults'] ?? {}) as PolicyLayer,
    types: new Map(Object.entries((group['types'] ?? {}) as Record<string, PolicyLayer>)),
    projects: new Map(projects),
  };
}

/** Where a path of keys was last written. */
function locator(sources: readonly Source[], entry: string): LoadedConfig['where'] {
  return (path) => {
    const source =
      [...sources].reverse().find(({ yaml }) => holds(yaml.value, path)) ?? sources.at(-1);
    return source ? `${source.name}:${source.yaml.lineOf(path)}` : printable(entry);
  };
}

/** What only the merged policy can show. */
function crossProblems(
  groups: readonly GroupConfig[],
  at: LoadedConfig['where'],
  entry: string,
): string[] {
  const problems: string[] = [];

  if (groups.length === 0) {
    problems.push(`${printable(entry)}: declares no group. Add one under "groups"`);
  }
  for (const group of groups) {
    const lower = group.path.toLowerCase();
    for (const other of groups) {
      if (!other.path.toLowerCase().startsWith(`${lower}/`)) continue;
      problems.push(
        `${at(['groups', other.path])}: the group ${quote(other.path)} is inside ${quote(group.path)}, so its projects would have two policies. Keep one of them`,
      );
    }
    for (const project of group.projects.values()) {
      if (project.type === undefined || group.types.has(project.type)) continue;
      const known = [...group.types.keys()].map(quote).join(', ') || 'none';
      problems.push(
        `${at(['groups', group.path, 'projects', project.path, 'type'])}: the type ${quote(project.type)} of ${quote(project.path)} is not defined. Types of the group: ${known}`,
      );
    }
  }
  for (const group of groups) {
    /** A path no project has stands for those the file does not name. */
    for (const path of ['', ...[...group.projects.values()].map((project) => project.path)]) {
      const { settings, origins, type } = resolvePolicy(group, path);
      if (type !== undefined && !group.types.has(type)) continue;
      const both = ['approvals.reset_on_push', 'approvals.reset_code_owners'];
      if (!both.every((key) => settings.get(key) === true)) continue;
      const where = at(['groups', group.path, ...(origins.get(both[1]!) ?? [])]);
      const message = `${where}: "approvals.reset_code_owners" needs "approvals.reset_on_push" to be false`;
      if (!problems.includes(message)) problems.push(message);
    }
  }
  return problems;
}

function holds(value: unknown, path: readonly string[]): boolean {
  let held = value;
  for (const key of path) {
    if (!isMapping(held) || !Object.hasOwn(held, key)) return false;
    held = held[key];
  }
  return true;
}
