/**
 * Groups, members and shares in the fake server, answering as GitLab CE 19.7
 * does: it answers success to what a subgroup cannot hold, replaces the whole
 * protection of new projects, removes a member from everything below unless
 * told otherwise and cannot edit a share.
 */

import { missing } from './fake-resources.js';
import type { Forced, Received } from './fake-gitlab.js';

type Attributes = Record<string, unknown>;

/** A user of the instance. */
export interface Account {
  id: number;
  username: string;
  bot: boolean;
  state: string;
}

/** A direct member of a group or a project. */
export interface Member {
  id: number;
  username: string;
  state: string;
  access_level: number;
  expires_at: string | null;
}

/** What the routes work on. */
export interface Contents {
  readonly groups: readonly Attributes[];
  readonly projects: readonly Attributes[];
  readonly accounts: readonly Account[];
  /** Direct members by the id of the group or project. */
  readonly members: Map<unknown, Member[]>;
}

const VISIBILITY = ['private', 'internal', 'public'];

/** What a group of a new instance holds besides what the fixture says. */
export const GROUP_DEFAULTS: Attributes = {
  description: '',
  request_access_enabled: true,
  lfs_enabled: true,
  emails_enabled: true,
  mentions_disabled: null,
  default_branch: null,
  share_with_group_lock: false,
  shared_runners_setting: 'enabled',
  prevent_sharing_groups_outside_hierarchy: false,
};

const refused = (status: number, message: string): Forced => ({ status, body: { message } });

const pathOf = (target: Attributes): string =>
  String(target['full_path'] ?? target['path_with_namespace']);

const inside = (path: string, above: string): boolean =>
  path.toLowerCase().startsWith(`${above.toLowerCase()}/`);

/** The groups a group or project is in, and itself. */
function lineOf(contents: Contents, target: Attributes): Attributes[] {
  return contents.groups.filter(
    (group) => group === target || inside(pathOf(target), pathOf(group)),
  );
}

function below(contents: Contents, group: Attributes): Attributes[] {
  return [...contents.groups, ...contents.projects].filter((entry) =>
    inside(pathOf(entry), pathOf(group)),
  );
}

/** Edit a group: unknown keys are ignored and answered with success. */
export function editGroup(contents: Contents, group: Attributes, sent: Attributes): Forced {
  const visibility = sent['visibility'];
  if (typeof visibility === 'string') {
    const rank = VISIBILITY.indexOf(visibility);
    const above = lineOf(contents, group).filter((entry) => entry !== group);
    if (above.some((entry) => rank > VISIBILITY.indexOf(String(entry['visibility'])))) {
      return refused(400, 'visibility is not allowed in this group');
    }
    const wider = below(contents, group).some(
      (entry) => VISIBILITY.indexOf(String(entry['visibility'])) > rank,
    );
    if (wider) return refused(400, 'there are subgroups or projects with higher visibility');
  }
  for (const [name, value] of Object.entries(sent)) {
    if (name in group) group[name] = value;
  }
  const subgroups = below(contents, group).filter((entry) => 'full_path' in entry);
  for (const subgroup of subgroups) {
    if (sent['share_with_group_lock'] !== undefined) {
      subgroup['share_with_group_lock'] = sent['share_with_group_lock'];
    }
    if (sent['shared_runners_setting'] === 'disabled_and_unoverridable') {
      subgroup['shared_runners_setting'] = sent['shared_runners_setting'];
    }
  }
  return { status: 200, body: group };
}

/** The highest level a user has above a group or project. */
function inherited(contents: Contents, target: Attributes, user: number): number {
  const levels = lineOf(contents, target)
    .filter((group) => group !== target)
    .flatMap((group) => contents.members.get(group['id']) ?? [])
    .filter((member) => member.id === user)
    .map((member) => member.access_level);
  return Math.max(0, ...levels);
}

/** Whether a user is the only owner a group has. */
function lastOwner(contents: Contents, target: Attributes, user: number): boolean {
  if (!('full_path' in target)) return false;
  const owners = lineOf(contents, target)
    .flatMap((group) => contents.members.get(group['id']) ?? [])
    .filter((member) => member.access_level === 50);
  return owners.length > 0 && owners.every((member) => member.id === user);
}

const past = (date: unknown): boolean =>
  typeof date === 'string' && date !== '' && date < new Date().toISOString().slice(0, 10);

/** One request below `/groups/:id/members` or `/projects/:id/members`. */
export function memberRoute(
  contents: Contents,
  target: Attributes,
  { method, body, query }: Received,
  key: string | undefined,
  user?: string,
): Forced | { list: unknown[] } {
  const sent = (body ?? {}) as Attributes;
  const held = contents.members.get(target['id']) ?? [];
  contents.members.set(target['id'], held);
  if (method === 'GET' && key === 'all' && user === undefined) {
    const wanted = query.get('user_ids')?.split(',').map(Number);
    const every = lineOf(contents, target)
      .concat(target)
      .flatMap((entry) => contents.members.get(entry['id']) ?? []);
    const once = new Map(every.map((member) => [member.id, member]));
    return { list: [...once.values()].filter((member) => !wanted || wanted.includes(member.id)) };
  }
  if (method === 'GET' && key === 'all') {
    const found = lineOf(contents, target)
      .concat(target)
      .flatMap((entry) => contents.members.get(entry['id']) ?? [])
      .find((member) => String(member.id) === user);
    return found ? { status: 200, body: found } : missing();
  }
  if (method === 'GET') {
    const wanted = query.get('user_ids')?.split(',').map(Number);
    return { list: held.filter((member) => !wanted || wanted.includes(member.id)) };
  }
  const id = key === undefined ? Number(sent['user_id']) : Number(key);
  const found = held.find((member) => member.id === id);
  const level = Number(sent['access_level']);
  if (method !== 'DELETE') {
    if (past(sent['expires_at'])) return refused(400, 'Expires at cannot be a date in the past');
    if (level < inherited(contents, target, id)) {
      return refused(400, 'Access level should be greater than or equal to inherited membership');
    }
  }
  if (method === 'POST') {
    const account = contents.accounts.find((entry) => entry.id === id);
    if (!account) return refused(404, '404 User Not Found');
    if (found) return refused(409, 'Member already exists');
    const expires = (sent['expires_at'] as string | undefined) || null;
    const { username, state } = account;
    const member = { id, username, state, access_level: level, expires_at: expires };
    held.push(member);
    return { status: 201, body: member };
  }
  if (!found) return missing();
  const demotes = method === 'DELETE' || level < 50;
  if (found.access_level === 50 && demotes && lastOwner(contents, target, id)) {
    return refused(403, '403 Forbidden');
  }
  if (method === 'PUT') {
    found.access_level = level;
    if ('expires_at' in sent) found.expires_at = (sent['expires_at'] as string | null) || null;
    return { status: 200, body: found };
  }
  const reach = query.get('skip_subresources') === 'true' ? [] : below(contents, target);
  for (const entry of [target, ...reach]) {
    const list = contents.members.get(entry['id']) ?? [];
    contents.members.set(
      entry['id'],
      list.filter((member) => member.id !== id),
    );
  }
  return { status: 204 };
}

/** One request below `/groups/:id/share` or `/projects/:id/share`. */
export function shareRoute(
  contents: Contents,
  target: Attributes,
  { method, body }: Received,
  key: string | undefined,
): Forced {
  const sent = (body ?? {}) as Attributes;
  const held = (target['shared_with_groups'] ?? []) as Attributes[];
  if (method === 'DELETE') {
    const rest = held.filter((share) => String(share['group_id']) !== key);
    if (rest.length === held.length) return refused(404, '404 Group Link Not Found');
    target['shared_with_groups'] = rest;
    return { status: 204 };
  }
  if (method !== 'POST') return missing();
  const group = contents.groups.find((entry) => entry['id'] === sent['group_id']);
  if (!group) return refused(404, '404 Group Not Found');
  if (held.some((share) => share['group_id'] === group['id'])) return refused(409, 'Conflict');
  const namespace = lineOf(contents, target).at(-1);
  if (!('full_path' in target) && namespace?.['share_with_group_lock'] === true) {
    return refused(400, 'The project cannot be shared with a group');
  }
  if (past(sent['expires_at'])) return refused(400, 'Expires at cannot be a date in the past');
  const top = lineOf(contents, target)[0];
  if (
    top?.['prevent_sharing_groups_outside_hierarchy'] === true &&
    group !== top &&
    !inside(pathOf(group), pathOf(top))
  ) {
    return missing();
  }
  const share = {
    group_id: group['id'],
    group_full_path: group['full_path'],
    group_access_level: sent['group_access'],
    expires_at: sent['expires_at'] ?? null,
  };
  target['shared_with_groups'] = [...held, share];
  return { status: 201, body: share };
}

/** `GET /users` and `GET /users/:id`. */
export function userRoute(
  contents: Contents,
  { query }: Received,
  id: string | undefined,
): Forced | { list: unknown[] } {
  if (id !== undefined) {
    const account = contents.accounts.find((entry) => String(entry.id) === id);
    return account ? { status: 200, body: account } : missing();
  }
  const wanted = query.get('username')?.toLowerCase();
  return { list: contents.accounts.filter((entry) => entry.username.toLowerCase() === wanted) };
}
