/** The role levels of protected branches and tags. */

import type { Level } from '../types/index.js';

/** The number GitLab gives each level. */
export const LEVELS: Readonly<Record<Level, number>> = {
  'no one': 0,
  developers: 30,
  maintainers: 40,
  administrators: 60,
};

/** From the fewest who may to the most. */
const WIDTH = [0, 60, 40, 30];

/** One access level entry as GitLab holds it, with what removes it. */
export interface SideEntry {
  readonly id: number;
  readonly kind: 'level' | 'user' | 'group' | 'key';
  /** The role level, or the id of the user, group or deploy key. */
  readonly value: number;
}

/** Who may do one thing on a rule. */
export interface Side {
  /** Role levels, `0` being no one. */
  readonly roles: readonly number[];
  /** Ids of deploy keys. */
  readonly keys: readonly number[];
  readonly users: readonly number[];
  readonly groups: readonly number[];
  /** Whether it holds member roles, what the token cannot see or entries of an unknown kind. */
  readonly other: boolean;
  /** The entries read from GitLab. */
  readonly entries?: readonly SideEntry[];
}

/** How GitLab describes an entry that is a role alone, by level. */
const ROLE_TEXTS: Readonly<Record<number, readonly string[]>> = {
  0: ['No one', 'No One'],
  30: ['Developers + Maintainers'],
  40: ['Maintainers'],
  60: ['Instance admins'],
};

/**
 * Whether an entry that names no user, group or key is a role alone. GitLab
 * can describe a group or a key the token cannot see in its own words, so any
 * description that is not that of the level makes it something else.
 */
export function isRole(level: unknown, description: unknown): level is number {
  if (typeof level !== 'number') return false;
  if (description === undefined || description === null) return true;
  return ROLE_TEXTS[level]?.includes(String(description)) === true;
}

function entryOf(entry: Record<string, unknown>): Omit<SideEntry, 'id'> | undefined {
  const { user_id, group_id, member_role_id, deploy_key_id, access_level } = entry;
  if (member_role_id) return undefined;
  if (typeof user_id === 'number') return { kind: 'user', value: user_id };
  if (typeof group_id === 'number') return { kind: 'group', value: group_id };
  if (typeof deploy_key_id === 'number') return { kind: 'key', value: deploy_key_id };
  const role = isRole(access_level, entry['access_level_description']);
  return role ? { kind: 'level', value: access_level } : undefined;
}

/** Sort the access level entries GitLab returns. */
export function sideOf(held: unknown): Side {
  const entries: SideEntry[] = [];
  let other = !Array.isArray(held);
  for (const item of Array.isArray(held) ? held : []) {
    const found = entryOf(item as Record<string, unknown>);
    if (found) entries.push({ id: Number((item as { id?: unknown }).id), ...found });
    else other = true;
  }
  const of = (kind: SideEntry['kind']) =>
    entries.filter((entry) => entry.kind === kind).map((entry) => entry.value);
  return {
    roles: of('level'),
    keys: of('key'),
    users: of('user'),
    groups: of('group'),
    other,
    entries,
  };
}

/** A side that holds these role levels and nothing else. */
export function rolesOnly(roles: readonly number[]): Side {
  return { roles, keys: [], users: [], groups: [], other: false };
}

/** Whether a side holds users or groups. */
export const hasPeople = ({ users, groups }: Side): boolean => users.length + groups.length > 0;

const sameSet = (left: readonly number[], right: readonly number[]): boolean =>
  left.length === right.length && left.every((item) => right.includes(item));

/** Whether two sides let the same roles, keys, users and groups through. */
export const sameSide = (left: Side, right: Side): boolean =>
  sameSet(allowing(left.roles), allowing(right.roles)) &&
  sameSet(left.keys, right.keys) &&
  sameSet(left.users, right.users) &&
  sameSet(left.groups, right.groups);

/** Whether a side lets through a role, user, group or key that another did not. */
export const widened = (before: Side, after: Side): boolean =>
  width(after.roles) > width(before.roles) ||
  (['keys', 'users', 'groups'] as const).some((kind) =>
    after[kind].some((id) => !before[kind].includes(id)),
  );

/** The levels that allow somebody. */
export function allowing(roles: readonly number[]): number[] {
  return roles.filter((role) => role !== 0).sort((left, right) => left - right);
}

/** The words for a set of levels. */
export function levelName(roles: readonly number[]): string {
  const names = allowing(roles).map(
    (role) => Object.entries(LEVELS).find(([, level]) => level === role)?.[0] ?? `level ${role}`,
  );
  return names.join(' + ') || 'no one';
}

/** How many people a set of levels lets through, as a rank. */
export function width(roles: readonly number[]): number {
  return Math.max(0, ...allowing(roles).map((role) => WIDTH.indexOf(role)));
}
