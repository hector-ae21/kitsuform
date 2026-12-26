/** Reading what a group holds now, as a policy that asks for nothing else. */

import { Document, Scalar, visit } from 'yaml';
import { secretLike } from '../config/credential-scan.js';
import { ALL_GROUP_SETTINGS, ALL_SETTINGS, LISTS, PROJECT_MAPS } from '../config/shape.js';
import { isMapping, validate } from '../config/validate.js';
import { record } from '../gitlab/body.js';
import { discoverProjects } from '../gitlab/discover.js';
import { GitLabError } from '../gitlab/errors.js';
import { escapeJson, printable, quote } from '../report/format.js';
import { readGroupSettings } from '../resources/group-settings/adapter.js';
import { normalizeColor } from '../resources/labels/colors.js';
import { listLabels } from '../resources/labels/adapter.js';
import { formOfSide } from '../resources/access.js';
import { formOfRule, listApprovalRules } from '../resources/approval-rules/adapter.js';
import { LEVELS, hasPeople, levelName, rolesOnly } from '../resources/levels.js';
import type { Side } from '../resources/levels.js';
import { readDocument } from '../resources/map-settings.js';
import { NOBODY, readPeople } from '../resources/people.js';
import { unlessUnoffered } from '../resources/premium.js';
import {
  formOfEnvironment,
  listEnvironments,
} from '../resources/protected-environments/adapter.js';
import { listKeys } from '../resources/deploy-keys/adapter.js';
import type { DeployKey } from '../resources/deploy-keys/adapter.js';
import { listRules as listBranches } from '../resources/protected-branches/adapter.js';
import type { Rule } from '../resources/protected-branches/adapter.js';
import { listRules as listTags, singleLevel } from '../resources/protected-tags/adapter.js';
import { observe } from '../resources/settings/compare.js';
import type {
  AccessEntry,
  Group,
  People,
  ProjectRef,
  Reader,
  Setting,
  Snapshot,
} from '../types/index.js';

type Tree = Record<string, unknown>;

/** What one project holds, by setting key and by list. */
interface Held {
  readonly path: string;
  readonly values: ReadonlyMap<string, unknown>;
}

/** Collects what cannot be written, for the person who reads the file. */
type Omit = (where: string, what: string) => void;

/** Whether a text may hold a secret. */
type Secret = (text: string) => boolean;

/** How omissions are collected, and what is never written. */
interface Reading {
  /** Whether the instance may have the families of GitLab Premium. */
  readonly premium: boolean;
  /** What GitLab did not let be read, said once for the whole group. */
  readonly unoffered: Set<string>;
  readonly reader: Reader;
  readonly omit: Omit;
  readonly secret: Secret;
}

const FAMILIES = [
  'protected_branches',
  'protected_tags',
  'labels',
  'approval_rules',
  'protected_environments',
] as const;
type Family = (typeof FAMILIES)[number];

const NOUNS: Readonly<Record<Family, string>> = {
  protected_branches: 'protected branch',
  protected_tags: 'protected tag',
  labels: 'label',
  approval_rules: 'approval rule',
  protected_environments: 'protected environment',
};

/** The settings kept apart from the attributes of a project, by family. */
const MAPS = [
  { family: 'push_rules', endpoint: 'push_rule', noun: 'push rules' },
  { family: 'approvals', endpoint: 'approvals', noun: 'approval settings' },
] as const;

const mapSettings = (family: string): Setting[] =>
  Object.entries(PROJECT_MAPS[family] ?? {}).map(([name, shape]) => ({
    key: `${family}.${name}`,
    section: family,
    name,
    shape,
  }));

/** Whether any text of a value, at any depth, may hold a secret. */
function holdsSecret(value: unknown, secret: Secret): boolean {
  if (typeof value === 'string') return secret(value);
  if (Array.isArray(value)) return value.some((item) => holdsSecret(item, secret));
  if (!isMapping(value)) return false;
  return Object.entries(value).some(([key, item]) => secret(key) || holdsSecret(item, secret));
}

/** The values of the settings that the file can express. */
function settingsOf(
  attributes: Readonly<Record<string, unknown>>,
  settings: readonly Setting[],
  where: string,
  { omit, secret }: Reading,
): Map<string, unknown> {
  const values = new Map<string, unknown>();
  for (const { key, shape } of settings) {
    const observed = observe(attributes, shape);
    if (observed.state !== 'value') continue;
    const { value } = observed;
    if (value === null || value === '') continue;
    if (holdsSecret(value, secret)) omit(where, `${key}: it looks like it holds a secret`);
    else if (validate(shape, value).length > 0) omit(where, `${key}: the file cannot express it`);
    else values.set(key, value);
  }
  return values;
}

/** The word for one side of a rule, when a single role or no one says it all. */
function wordOf(side: Side): string | undefined {
  const name = levelName(side.roles);
  return !side.other && !hasPeople(side) && Object.hasOwn(LEVELS, name) ? name : undefined;
}

/** One side of a rule as the file writes it, or nothing when it cannot. */
function accessOf(side: Side, people: People): string | AccessEntry[] | undefined {
  if (!hasPeople(side)) return wordOf(side);
  const known =
    side.users.every((id) => people.userNames.has(id)) &&
    side.groups.every((id) => people.groupNames.has(id));
  return !side.other && known ? formOfSide(side, people) : undefined;
}

/** A branch rule as the file writes it, or nothing when it cannot. */
function branchOf(rule: Rule, keys: readonly DeployKey[], people: People): Tree | undefined {
  const push = accessOf(rule.push, people);
  const merge = accessOf(rule.merge, people);
  if (!push || !merge || rule.merge.keys.length > 0) return undefined;
  const titles: string[] = [];
  for (const id of rule.push.keys) {
    const key = keys.find((entry) => entry.id === id);
    if (!key?.canPush || keys.filter((entry) => entry.title === key.title).length > 1) {
      return undefined;
    }
    titles.push(key.title);
  }
  return {
    name: rule.name,
    push,
    merge,
    allow_force_push: rule.force,
    ...(titles.length === 0 ? {} : { deploy_keys: titles.sort() }),
  };
}

/** Run a listing that a disabled feature or a low role may refuse. */
async function allowed<Item>(read: () => Promise<Item[]>, refused: () => void): Promise<Item[]> {
  try {
    return await read();
  } catch (error) {
    if (!(error instanceof GitLabError)) throw error;
    if (error.kind !== 'forbidden' && error.kind !== 'not-found') throw error;
    refused();
    return [];
  }
}

/** What a family of GitLab Premium holds, or nothing when it cannot be read. */
async function offered<Item>(
  reading: Reading,
  what: string,
  read: () => Promise<Item>,
): Promise<Item | undefined> {
  const found = await unlessUnoffered(read);
  if (found === undefined) reading.unoffered.add(what);
  return found;
}

/** The push rules and approval settings of one project. */
async function mapsOf(reading: Reading, id: number, where: string) {
  const values: [string, unknown][] = [];
  if (!reading.premium) return values;
  for (const { family, endpoint, noun } of MAPS) {
    const held = await offered(reading, noun, () => readDocument(reading.reader, id, endpoint));
    if (held) values.push(...settingsOf(held, mapSettings(family), where, reading));
    /** Push rules may never have been configured; approval settings always exist. */
    if (held === null && family === 'approvals') {
      reading.omit(where, `${noun}: GitLab returned none`);
    }
  }
  return values;
}

/** The approval rules of one project that the file can express. */
async function approvalRulesOf(reading: Reading, id: number, where: string) {
  const found = reading.premium
    ? await offered(reading, 'approval rules', () => listApprovalRules(reading.reader, id))
    : undefined;
  if (!found) return [];
  const people = {
    ...NOBODY,
    userNames: new Map(found.users.map((user) => [user.id, user.name])),
    groupNames: new Map(found.groups.map((group) => [group.id, group.name])),
  };
  return found.rules.flatMap((rule) => {
    const why = !['regular', 'any_approver'].includes(rule.type)
      ? 'GitLab keeps it itself'
      : rule.hiddenGroups
        ? 'it has groups the token cannot see'
        : found.rules.filter((other) => other.name === rule.name).length > 1
          ? 'several rules have this name'
          : undefined;
    if (why === undefined) return [{ name: rule.name, entry: formOfRule(rule, people) as Tree }];
    const which = reading.secret(rule.name)
      ? 'an approval rule'
      : `approval rule ${quote(rule.name)}`;
    reading.omit(where, `${which}: ${why}`);
    return [];
  });
}

/** The protected environments of one project that the file can express. */
async function environmentsOf(reading: Reading, id: number, where: string) {
  const found = reading.premium
    ? await offered(reading, 'protected environments', () => listEnvironments(reading.reader, id))
    : undefined;
  if (!found) return [];
  const entries = found.flatMap((held) => [...held.deploy, ...held.approvals]);
  const ids = (kind: string) =>
    entries.filter((entry) => entry.kind === kind).map((entry) => entry.value);
  const people = await readPeople(reading.reader, id, {
    userIds: ids('user'),
    groupIds: ids('group'),
  });
  return found.map((held) => {
    const known = [...held.deploy, ...held.approvals].every(
      (entry) =>
        !entry.inherited &&
        entry.kind !== 'unknown' &&
        (entry.kind !== 'user' || people.userNames.has(entry.value)) &&
        (entry.kind !== 'group' || people.groupNames.has(entry.value)),
    );
    if (!known && !reading.secret(held.name)) {
      const why = 'it holds entries that the file cannot express';
      reading.omit(where, `protected environment ${quote(held.name)}: ${why}`);
    }
    const form = formOfEnvironment(held.name, held.deploy, held.approvals, people);
    return { name: held.name, entry: known ? (form as Tree) : undefined };
  });
}

/** The lists of one project, sorted by name. */
async function listsOf(reading: Reading, id: number, where: string) {
  const { reader, omit, secret } = reading;
  const list = <Item>(what: string, read: () => Promise<Item[]>) =>
    allowed(read, () => omit(where, `${what}: GitLab does not let the token list them`));
  const own = await list('protected branches', () => listBranches(reader, id));
  const rules = own.filter((rule) => !rule.inherited);
  const keys = rules.some((rule) => rule.push.keys.length > 0)
    ? await list('deploy keys', () => listKeys(reader, id))
    : [];
  const tags = await list('protected tags', () => listTags(reader, id));
  const sides = [
    ...rules.flatMap((rule) => [rule.push, rule.merge]),
    ...tags.map((rule) => rule.create),
  ];
  const people = await readPeople(reader, id, {
    userIds: sides.flatMap((side) => side.users),
    groupIds: sides.flatMap((side) => side.groups),
  });
  const approvals = await approvalRulesOf(reading, id, where);
  const environments = await environmentsOf(reading, id, where);
  const labels = await list('labels', () => listLabels(reader, id));

  const lists = new Map<string, unknown>();
  /** A name that may hold a secret is not repeated, not even to say it was left out. */
  const keep = (family: Family, name: string, entry: Tree | undefined, into: Tree[]) => {
    if (secret(name)) omit(where, `a ${NOUNS[family]} whose name looks like a secret`);
    else if (entry && holdsSecret(entry, secret)) {
      const what =
        family === 'protected_branches'
          ? 'a deploy key title looks like a secret'
          : 'it holds something that looks like a secret';
      omit(where, `${family} ${quote(name)}: ${what}`);
    } else if (entry && validate(LISTS[family], [entry]).length === 0) into.push(entry);
    else omit(where, `${family} ${quote(name)}: the file cannot express it`);
  };
  const branches: Tree[] = [];
  for (const rule of rules) {
    keep('protected_branches', rule.name, branchOf(rule, keys, people), branches);
  }
  const protectedTags: Tree[] = [];
  for (const rule of tags) {
    const level = singleLevel(rule);
    const create =
      level !== undefined
        ? wordOf(rolesOnly([level]))
        : hasPeople(rule.create) && rule.create.keys.length === 0
          ? accessOf(rule.create, people)
          : undefined;
    const entry = create ? { name: rule.name, create } : undefined;
    keep('protected_tags', rule.name, entry, protectedTags);
  }
  const ownLabels: Tree[] = [];
  for (const { name, color, description } of labels.filter((label) => label.own)) {
    const hex = normalizeColor(color);
    const fits = hex !== undefined && [...description].length <= 255;
    const entry = { name, color: hex, ...(description ? { description } : {}) };
    keep('labels', name, fits ? entry : undefined, ownLabels);
  }
  const approvalEntries: Tree[] = [];
  for (const { name, entry } of approvals) keep('approval_rules', name, entry, approvalEntries);
  const protections: Tree[] = [];
  for (const { name, entry } of environments) {
    if (entry) keep('protected_environments', name, entry, protections);
  }
  for (const [family, entries] of [
    ['approval_rules', approvalEntries],
    ['protected_environments', protections],
    ['protected_branches', branches],
    ['protected_tags', protectedTags],
    ['labels', ownLabels],
  ] as const) {
    const sorted = entries.sort((a, b) => String(a['name']).localeCompare(String(b['name']), 'en'));
    if (sorted.length > 0) lists.set(family, sorted);
  }
  return lists;
}

async function heldOf(reading: Reading, project: ProjectRef): Promise<Held> {
  const path = `/projects/${project.id}`;
  const attributes = record(await reading.reader.get(path), path);
  const values = new Map([
    ...settingsOf(attributes, ALL_SETTINGS, project.path, reading),
    ...(await mapsOf(reading, project.id, project.path)),
    ...(await listsOf(reading, project.id, project.path)),
  ]);
  return { path: project.path, values };
}

/** Text that is equal for values the plan treats as equal. */
function sameness(value: unknown): string {
  const texts = Array.isArray(value) && value.every((item) => typeof item === 'string');
  return JSON.stringify(
    texts ? [...new Set(value.map((item) => String(item).toLowerCase()))].sort() : value,
  );
}

/** The value two or more projects share that more than half of them hold. */
function commonOf(key: string, projects: readonly Held[]): { value: unknown } | undefined {
  const counts = new Map<string, { value: unknown; count: number }>();
  for (const { values } of projects) {
    if (!values.has(key)) continue;
    const value = values.get(key);
    const found = counts.get(sameness(value)) ?? { value, count: 0 };
    counts.set(sameness(value), { value: found.value, count: found.count + 1 });
  }
  return [...counts.values()].find(({ count }) => count >= 2 && count > projects.length / 2);
}

/** Put a `section.name` or `section.part.name` key in a layer. */
function put(layer: Tree, key: string, value: unknown): void {
  const parts = key.split('.');
  const last = parts.pop() ?? key;
  let at = layer;
  for (const part of parts) {
    const inner = at[part];
    at[part] = isMapping(inner) ? inner : {};
    at = at[part] as Tree;
  }
  at[last] = value;
}

/**
 * `defaults` with what most projects share, and what differs of each. Without
 * `shared` there are no defaults, so that a project the file cannot name is not
 * managed at all.
 */
function projectsPart(projects: readonly Held[], shared: boolean): Tree {
  const defaults: Tree = {};
  const entries = new Map<string, Tree>();
  const keys = [
    ...ALL_SETTINGS.map(({ key }) => key),
    ...MAPS.flatMap(({ family }) => mapSettings(family).map(({ key }) => key)),
    ...FAMILIES,
  ];
  for (const key of keys) {
    const common = shared ? commonOf(key, projects) : undefined;
    if (common) put(defaults, key, common.value);
    for (const { path, values } of projects) {
      const has = values.has(key);
      if (common ? has && sameness(values.get(key)) === sameness(common.value) : !has) continue;
      const entry = entries.get(path) ?? {};
      entries.set(path, entry);
      put(entry, key, has ? values.get(key) : null);
    }
  }
  const listed = projects.flatMap(({ path }) => {
    const entry = entries.get(path);
    return entry ? [[path, entry] as const] : [];
  });
  return {
    ...(Object.keys(defaults).length === 0 ? {} : { defaults }),
    ...(listed.length === 0 ? {} : { projects: Object.fromEntries(listed) }),
  };
}

/** The settings of one group, as its `settings` key. */
async function groupPart(reading: Reading, id: number, where: string): Promise<Tree> {
  const { attributes, protection } = await readGroupSettings(reading.reader, id);
  const parts: Tree = { ...attributes };
  if (protection['allowed_to_push'] === undefined) delete parts['protection_push'];
  if (protection['allowed_to_merge'] === undefined) delete parts['protection_merge'];
  const layer: Tree = {};
  for (const [key, value] of settingsOf(parts, ALL_GROUP_SETTINGS, where, reading)) {
    put(layer, key, value);
  }
  return layer;
}

/** Every subgroup of a group, by path below it. */
async function subgroupsOf(reader: Reader, group: Group): Promise<{ id: number; path: string }[]> {
  const path = `/groups/${group.id}/descendant_groups`;
  return (await reader.getAll(path))
    .map((item) => record(item, path))
    .filter((body) => !(body['marked_for_deletion_on'] ?? body['marked_for_deletion_at']))
    .map((body) => ({
      id: Number(body['id']),
      path: String(body['full_path']).slice(group.fullPath.length + 1),
    }))
    .sort((left, right) => left.path.localeCompare(right.path, 'en'));
}

const NEVER =
  'Members, shared groups, CI/CD variables, webhooks, deploy keys and anything else that may hold a secret are never written.';

/** The YAML of a document, with what could be taken for something else written as `\uXXXX`. */
function written(value: unknown): string {
  const document = new Document(value, { aliasDuplicateObjects: false });
  visit(document, {
    Scalar(_, node) {
      const { value: text } = node;
      /** Only a double-quoted text can hold the escapes. */
      if (typeof text === 'string' && escapeJson(text) !== text) node.type = Scalar.QUOTE_DOUBLE;
    },
  });
  return escapeJson(document.toString({ lineWidth: 0, doubleQuotedAsJSON: true }));
}

/**
 * Read a group, its subgroups and its projects, and write the policy that asks
 * for exactly what they hold. Only reads.
 *
 * @param path - Full path of the group.
 * @param token - The token in use, which is never written.
 * @param premium - Whether to read the families of GitLab Premium.
 * @returns The YAML, and what was left out of it.
 */
export async function snapshotGroup(
  reader: Reader,
  path: string,
  token: string,
  premium = false,
): Promise<Snapshot> {
  const { group, projects } = await discoverProjects(reader, path);
  const omitted: string[] = [];
  const reading: Reading = {
    reader,
    premium,
    unoffered: new Set(),
    omit: (where, what) => {
      omitted.push(`${printable(where)}: ${what}`);
    },
    secret: (text) => secretLike(text, token),
  };
  const live = projects.filter((project) => !project.archived && !project.pendingDeletion);
  const named = live.filter((project) => !reading.secret(project.path));
  for (let at = named.length; at < live.length; at += 1) {
    omitted.push('a project whose path looks like a secret, so there are no "defaults"');
  }
  const held = await Promise.all(named.map((project) => heldOf(reading, project)));

  const settings = await groupPart(reading, group.id, group.fullPath);
  const subgroups: [string, Tree][] = [];
  for (const subgroup of await subgroupsOf(reader, group)) {
    if (reading.secret(subgroup.path)) {
      omitted.push('a subgroup whose path looks like a secret');
      continue;
    }
    const own = await groupPart(reading, subgroup.id, subgroup.path);
    if (Object.keys(own).length > 0) subgroups.push([subgroup.path, own]);
  }
  const entry: Tree = {
    ...settings,
    ...(subgroups.length === 0 ? {} : { subgroups: Object.fromEntries(subgroups) }),
    ...projectsPart(held, named.length === live.length),
  };
  for (const what of reading.unoffered) {
    omitted.push(
      `${what}: GitLab does not let the token read them in every project (GitLab Premium, or a higher role)`,
    );
  }
  const left = projects.length - live.length;
  if (left > 0) omitted.push(`${left} archived or deleted projects are not listed`);
  omitted.sort((a, b) => a.localeCompare(b, 'en'));

  const comments = [
    `Written by "kitsuform init" from the group ${quote(group.fullPath)}.`,
    NEVER,
    ...(omitted.length === 0 ? [] : ['Not written:', ...omitted.map((line) => `  ${line}`)]),
  ];
  const body = written({ version: 1, groups: { [group.fullPath]: entry } });
  const yaml = `${comments.map((line) => `# ${line}`).join('\n')}\n${body}`;
  return { yaml, omitted, projects: named.length, subgroups: subgroups.length, never: NEVER };
}
