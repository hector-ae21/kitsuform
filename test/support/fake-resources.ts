/**
 * The resources of a project in the fake server, answering as GitLab CE 19.7
 * does: it answers success to what it ignores, resets an omitted force push,
 * lists inherited labels and cannot edit a protected tag.
 */

import { normalizeColor } from '../../src/resources/labels/colors.js';
import type { Forced, Received } from './fake-gitlab.js';
import type { Premium } from './fake-premium.js';
import { secretRoute } from './fake-secrets.js';
import type { Hook, Variable } from './fake-secrets.js';

type Body = Record<string, unknown>;

/** One entry of an access level list. */
export interface Access {
  id?: number;
  access_level?: number;
  user_id?: number | null;
  group_id?: number | null;
  deploy_key_id?: number;
}

export interface Branch {
  rule: number;
  name: string;
  push_access_levels: Access[];
  merge_access_levels: Access[];
  allow_force_push: boolean;
  inherited?: boolean;
}

export interface Tag {
  name: string;
  create_access_levels: Access[];
}

export interface Label {
  id: number;
  name: string;
  color: string;
  description: string | null;
}

export interface Key {
  id: number;
  title: string;
  can_push: boolean;
  /** The public key. */
  key?: string;
}

/** What one project holds besides its settings. */
export interface Resources {
  branches: Branch[];
  tags: Tag[];
  labels: Label[];
  keys: Key[];
  variables: Variable[];
  hooks: Hook[];
  /** Branches of the repository. */
  refs: string[];
  /** Present when the project has GitLab Premium. */
  premium?: Premium;
}

export const missing = (): Forced => ({ status: 404, body: { message: '404 Not Found' } });

const refused = (status: number, message: string): Forced => ({ status, body: { message } });

/** The access entries of a level, as GitLab holds them. */
export const access = (level: number): Access[] => [{ access_level: level }];

const HEX = /^#(?:[0-9a-f]{3}){1,2}$/i;

/** The colour GitLab stores: hexadecimal as written, names as `#RRGGBB`. */
function storedColor(color: string): string | undefined {
  if (HEX.test(color)) return color;
  return /^[a-z]+$/i.test(color) ? (normalizeColor(color) ?? undefined) : undefined;
}

let ids = 1000;
const nextId = (): number => (ids += 1);

/** A label as a group or a test adds it. */
export function label(name: string, color = '#000000', description: string | null = null): Label {
  return { id: nextId(), name, color, description };
}

export function emptyResources(): Resources {
  return {
    branches: [],
    tags: [],
    labels: [],
    keys: [],
    variables: [],
    hooks: [],
    refs: ['main'],
  };
}

/** A protected branch as a test adds it. */
export function branch(name: string, push: number, merge: number, force = false): Branch {
  return {
    rule: nextId(),
    name,
    push_access_levels: access(push),
    merge_access_levels: access(merge),
    allow_force_push: force,
  };
}

function protect(state: Resources, body: Body): Forced {
  const name = String(body['name']);
  if (state.branches.some((entry) => entry.name === name)) {
    return refused(409, `Protected branch '${name}' already exists`);
  }
  const rule = branch(
    name,
    Number(body['push_access_level'] ?? 40),
    Number(body['merge_access_level'] ?? 40),
    body['allow_force_push'] === true,
  );
  for (const entry of (body['allowed_to_push'] ?? []) as { deploy_key_id: number }[]) {
    if (!state.keys.some((key) => key.id === entry.deploy_key_id && key.can_push)) {
      return refused(422, 'Push access levels deploy key is not enabled for this project');
    }
    rule.push_access_levels.push({ access_level: 40, deploy_key_id: entry.deploy_key_id });
  }
  state.branches.push(rule);
  return { status: 201, body: rule };
}

function createLabel(state: Resources, inherited: Label[], body: Body): Forced {
  const name = String(body['name']).trim();
  if (name.includes(',')) return refused(400, 'title is invalid');
  const color = storedColor(String(body['color']));
  if (!color) return refused(400, 'color must be a valid color code');
  if ([...state.labels, ...inherited].some((entry) => entry.name === name)) {
    return refused(409, 'Label already exists');
  }
  const created = label(name, color, (body['description'] as string | undefined) ?? null);
  state.labels.push(created);
  return { status: 201, body: created };
}

function changeLabel(state: Resources, key: string, body: Body): Forced {
  const found = state.labels.find((entry) => String(entry.id) === key || entry.name === key);
  if (!found) return missing();
  if (Object.keys(body).length === 0) return refused(400, 'at least one parameter is required');
  if (body['color'] !== undefined) {
    const color = storedColor(String(body['color']));
    if (!color) return refused(400, 'color must be a valid color code');
    found.color = color;
  }
  if (body['new_name'] !== undefined) found.name = String(body['new_name']);
  if (body['description'] !== undefined) found.description = String(body['description']);
  return { status: 200, body: found };
}

/** One request below `/projects/:id/`, other than the project itself. */
export function resourceRoute(
  state: Resources,
  inherited: Label[],
  received: Received,
  [family, key]: readonly (string | undefined)[],
): Forced | { list: unknown[] } {
  const secret = secretRoute(state, received, [family, key]);
  if (secret) return secret;
  const { method, body } = received;
  const sent = (body ?? {}) as Body;
  const name = key === undefined ? undefined : decodeURIComponent(key);
  const removeFrom = <T>(list: T[], match: (entry: T) => boolean): Forced => {
    const at = list.findIndex(match);
    if (at < 0) return missing();
    list.splice(at, 1);
    return { status: 204 };
  };

  if (family === 'protected_branches') {
    if (method === 'GET') return { list: state.branches };
    if (method === 'POST') return protect(state, sent);
    if (method === 'DELETE') return removeFrom(state.branches, (entry) => entry.name === name);
    const found = state.branches.find((entry) => entry.name === name);
    if (method !== 'PATCH' || !found) return missing();
    if (typeof sent['allow_force_push'] === 'boolean') {
      found.allow_force_push = sent['allow_force_push'];
    }
    return { status: 200, body: found };
  }
  if (family === 'protected_tags') {
    if (method === 'GET') return { list: state.tags };
    if (method === 'DELETE') return removeFrom(state.tags, (entry) => entry.name === name);
    if (method !== 'POST') return missing();
    const tag = {
      name: String(sent['name']),
      create_access_levels: access(Number(sent['create_access_level'] ?? 40)),
    };
    if (state.tags.some((entry) => entry.name === tag.name)) {
      return refused(422, `Protected tag '${tag.name}' already exists`);
    }
    state.tags.push(tag);
    return { status: 201, body: tag };
  }
  if (family === 'labels') {
    if (method === 'GET') {
      const own = state.labels.map((entry) => ({ ...entry, is_project_label: true }));
      const above = inherited.map((entry) => ({ ...entry, is_project_label: false }));
      return { list: [...own, ...above] };
    }
    if (method === 'POST') return createLabel(state, inherited, sent);
    if (method === 'PUT') return changeLabel(state, name ?? '', sent);
    return removeFrom(state.labels, (entry) => String(entry.id) === name || entry.name === name);
  }
  return missing();
}

interface LevelInput {
  accessLevel?: number;
  deployKeyId?: string;
}

interface Update {
  id: string;
  branchProtection: {
    allowForcePush?: boolean;
    pushAccessLevels?: LevelInput[];
    mergeAccessLevels?: LevelInput[];
  };
}

const ruleId = (rule: Branch): string => `gid://gitlab/Projects::BranchRule/${rule.rule}`;

function levels(state: Resources, inputs: LevelInput[]): Access[] | string {
  const entries: Access[] = [];
  for (const { accessLevel, deployKeyId } of inputs) {
    if (deployKeyId === undefined) {
      entries.push({ access_level: accessLevel ?? 40 });
      continue;
    }
    const id = Number(deployKeyId.split('/').at(-1));
    const key = state.keys.find((entry) => entry.id === id);
    if (!key) return "Push access levels deploy key can't be blank";
    if (!key.can_push) return 'Push access levels deploy key is not enabled for this project';
    entries.push({ access_level: 40, deploy_key_id: id });
  }
  return entries;
}

/** `branchRuleUpdate`: an omitted force push becomes false, omitted levels stay. */
function branchRuleUpdate(projects: readonly Resources[], input: Update): Forced {
  const answer = (errors: string[]): Forced => ({
    status: 200,
    body: { data: { branchRuleUpdate: { errors } } },
  });
  for (const state of projects) {
    const rule = state.branches.find((entry) => ruleId(entry) === input.id);
    if (!rule) continue;
    const { allowForcePush, pushAccessLevels, mergeAccessLevels } = input.branchProtection;
    const push = pushAccessLevels && levels(state, pushAccessLevels);
    const merge = mergeAccessLevels && levels(state, mergeAccessLevels);
    if (typeof push === 'string') return answer([push]);
    if (typeof merge === 'string') return answer([merge]);
    rule.allow_force_push = allowForcePush ?? false;
    if (push) rule.push_access_levels = push;
    if (merge) rule.merge_access_levels = merge;
    return answer([]);
  }
  return answer(['Branch rule not found']);
}

/** The two operations Kitsuform uses. */
export function graphql(
  projects: ReadonlyMap<string, Resources>,
  { query, variables }: { query: string; variables: Body },
): Forced {
  if (query.startsWith('mutation')) {
    return branchRuleUpdate([...projects.values()], variables['input'] as Update);
  }
  if (!query.includes('branchRules')) {
    return { status: 200, body: { errors: [{ message: 'Field does not exist' }] } };
  }
  const state = projects.get(String(variables['path']));
  if (!state) return { status: 200, body: { data: { project: null } } };
  const nodes = [
    { id: 'gid://gitlab/Projects::AllBranchesRule/1', name: 'All branches' },
    ...state.branches.map((rule) => ({ id: ruleId(rule), name: rule.name })),
  ];
  const branchRules = { nodes, pageInfo: { hasNextPage: false, endCursor: 'end' } };
  const fullPath = String(variables['path']);
  return { status: 200, body: { data: { project: { fullPath, branchRules } } } };
}
