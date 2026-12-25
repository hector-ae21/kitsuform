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

/** Who may do one thing on a rule. */
export interface Side {
  /** Role levels, `0` being no one. */
  readonly roles: readonly number[];
  /** Ids of deploy keys. */
  readonly keys: readonly number[];
  /** Whether it holds users, groups, member roles or entries of an unknown kind. */
  readonly other: boolean;
}

/** Sort the access level entries GitLab returns. */
export function sideOf(entries: unknown): Side {
  const roles: number[] = [];
  const keys: number[] = [];
  let other = !Array.isArray(entries);
  for (const entry of Array.isArray(entries) ? entries : []) {
    const { user_id, group_id, member_role_id, deploy_key_id, access_level } = entry as Record<
      string,
      unknown
    >;
    if (user_id || group_id || member_role_id) other = true;
    else if (typeof deploy_key_id === 'number') keys.push(deploy_key_id);
    else if (typeof access_level === 'number') roles.push(access_level);
    else other = true;
  }
  return { roles, keys, other };
}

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
