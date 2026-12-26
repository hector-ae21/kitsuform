/** Who a policy lets do something: a role alone, or roles, users and groups. */

import type { AccessEntry, AccessRule, People, Refusal } from '../types/index.js';
import { LEVELS, allowing, hasPeople, levelName, rolesOnly } from './levels.js';
import type { Side } from './levels.js';
import { groupIds, groupName, userIds, userName } from './people.js';

const DEVELOPER = 30;

/** The entries of a list, or none for a role alone. */
export const listOf = (access: AccessRule | undefined): readonly AccessEntry[] =>
  typeof access === 'object' ? access : [];

/** The usernames and group paths that lists name. */
export function namedIn(rules: readonly (AccessRule | undefined)[]) {
  const entries = rules.flatMap(listOf);
  return {
    users: entries.flatMap(({ user }) => (user === undefined ? [] : [user])),
    groups: entries.flatMap(({ group }) => (group === undefined ? [] : [group])),
  };
}

/** Why Community Edition cannot hold what rules ask for, if it cannot. */
export function premiumNeed(rules: readonly (AccessRule | undefined)[]): string | undefined {
  const { users, groups } = namedIn(rules);
  if (users.length + groups.length > 0) return 'Users and groups in a rule need GitLab Premium.';
  const several = rules.some((access) => {
    const roles = listOf(access).flatMap(({ level }) =>
      level === undefined || level === 'no one' ? [] : [level],
    );
    return new Set(roles).size > 1;
  });
  return several ? 'Several roles in a rule need GitLab Premium.' : undefined;
}

/** The side a policy asks for, or why it cannot be had. */
export function sideFor(access: AccessRule, people: People): { side: Side } | Refusal {
  if (typeof access === 'string') return { side: rolesOnly([LEVELS[access]]) };
  const { users, groups } = namedIn([access]);
  const found = userIds(users, people, DEVELOPER);
  if ('code' in found) return found;
  const invited = groupIds(groups, people);
  if ('code' in invited) return invited;
  const roles = access.flatMap(({ level }) => (level === undefined ? [] : [LEVELS[level]]));
  const side = { ...rolesOnly([...new Set(roles)]), users: found.ids, groups: invited.ids };
  return { side };
}

/** A side in the words of the policy file, without its deploy keys. */
export function formOfSide(side: Side, people: People): string | AccessEntry[] {
  if (!hasPeople(side)) return levelName(side.roles);
  const sorted = (names: string[]) => names.sort((a, b) => a.localeCompare(b, 'en'));
  return [
    ...allowing(side.roles).map((role) => ({ level: levelName([role]) }) as AccessEntry),
    ...sorted(side.users.map((id) => userName(people, id))).map((user) => ({ user })),
    ...sorted(side.groups.map((id) => groupName(people, id))).map((group) => ({ group })),
  ];
}

/** The entries GitLab takes for a side, never an empty list. */
export function accessBody(side: Side): Record<string, number>[] {
  const roles = allowing(side.roles);
  const others = [
    ...side.users.map((id) => ({ user_id: id })),
    ...side.groups.map((id) => ({ group_id: id })),
    ...side.keys.map((id) => ({ deploy_key_id: id })),
  ];
  const levels = roles.length === 0 && others.length === 0 ? [0] : roles;
  return [...levels.map((level) => ({ access_level: level })), ...others];
}

const KINDS = { access_level: 'level', user_id: 'user', group_id: 'group', deploy_key_id: 'key' };

/**
 * What turns the entries GitLab holds into those of another side: what is
 * added first, then what is destroyed.
 */
export function accessChanges(held: Side, wanted: Side): Record<string, unknown>[] {
  const body = accessBody(wanted);
  const claim = (kind: string, value: number) => `${kind}:${value}`;
  const claims = body.map((entry) => {
    const [name = '', value = 0] = Object.entries(entry)[0] ?? [];
    return claim(KINDS[name as keyof typeof KINDS], value);
  });
  const entries = held.entries ?? [];
  const holds = new Set(entries.map(({ kind, value }) => claim(kind, value)));
  return [
    ...body.filter((_, at) => !holds.has(claims[at]!)),
    ...entries
      .filter(({ kind, value }) => !claims.includes(claim(kind, value)))
      .map(({ id }) => ({ id, _destroy: true })),
  ];
}
