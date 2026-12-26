/** The users and groups that rules name, and those GitLab holds in them. */

import { record } from '../gitlab/body.js';
import { readGroup } from '../gitlab/discover.js';
import { GitLabError } from '../gitlab/errors.js';
import { quote } from '../report/format.js';
import type { People, Person, Reader, Refusal } from '../types/index.js';
import { listMembers } from './members/adapter.js';

/** Nobody at all, for a rule that involves no user or group. */
export const NOBODY: People = {
  users: new Map(),
  groups: new Map(),
  userNames: new Map(),
  groupNames: new Map(),
  members: new Map(),
};

/** What to look up: names a policy declares, and ids GitLab holds. */
export interface Wanted {
  readonly users?: readonly string[];
  readonly groups?: readonly string[];
  readonly userIds?: readonly number[];
  readonly groupIds?: readonly number[];
  /** Names already known, such as those a rule comes with. */
  readonly known?: { readonly users?: readonly Person[]; readonly groups?: readonly Person[] };
}

/** `undefined` for what does not exist or the token cannot see. */
async function unlessHidden<Item>(read: () => Promise<Item>): Promise<Item | undefined> {
  try {
    return await read();
  } catch (error) {
    const hidden = error instanceof GitLabError && ['forbidden', 'not-found'].includes(error.kind);
    if (hidden) return undefined;
    throw error;
  }
}

async function userByName(reader: Reader, name: string): Promise<Person | undefined> {
  const found = await reader.get('/users', { username: name });
  const [first] = Array.isArray(found) ? found : [];
  if (first === undefined) return undefined;
  const body = record(first, '/users');
  return { id: Number(body['id']), name: String(body['username']) };
}

async function userById(reader: Reader, id: number): Promise<Person | undefined> {
  const path = `/users/${id}`;
  return unlessHidden(async () => {
    const body = record(await reader.get(path), path);
    return { id, name: String(body['username']) };
  });
}

async function groupOf(reader: Reader, id: string | number): Promise<Person | undefined> {
  return unlessHidden(async () => {
    const group = await readGroup(reader, id);
    return { id: group.id, name: group.fullPath };
  });
}

/**
 * Look up everything a family needs to compare and to report.
 *
 * @param project - Id of the project whose members the declared users must be.
 */
export async function readPeople(reader: Reader, project: number, wanted: Wanted): Promise<People> {
  const users = new Map<string, Person>();
  const groups = new Map<string, Person>();
  const userNames = new Map((wanted.known?.users ?? []).map(({ id, name }) => [id, name]));
  const groupNames = new Map((wanted.known?.groups ?? []).map(({ id, name }) => [id, name]));
  for (const name of new Set(wanted.users)) {
    const found = await userByName(reader, name);
    if (!found) continue;
    users.set(name.toLowerCase(), found);
    userNames.set(found.id, found.name);
  }
  for (const name of new Set(wanted.groups)) {
    const found = await groupOf(reader, name);
    if (!found) continue;
    groups.set(name.toLowerCase(), found);
    groupNames.set(found.id, found.name);
  }
  for (const id of new Set(wanted.userIds)) {
    const found = userNames.has(id) ? undefined : await userById(reader, id);
    if (found) userNames.set(id, found.name);
  }
  for (const id of new Set(wanted.groupIds)) {
    const found = groupNames.has(id) ? undefined : await groupOf(reader, id);
    if (found) groupNames.set(id, found.name);
  }
  const ids = [...users.values()].map((user) => user.id);
  const members =
    ids.length === 0 ? [] : await listMembers(reader, `/projects/${project}/members/all`, ids);
  return {
    users,
    groups,
    userNames,
    groupNames,
    members: new Map(members.map((member) => [member.id, member.level])),
  };
}

/** The users with these names who are members at `minimum` or above, or why not. */
export function userIds(
  names: readonly string[],
  { users, members }: People,
  minimum: number,
): { ids: number[] } | Refusal {
  const ids: number[] = [];
  for (const name of names) {
    const user = users.get(name.toLowerCase());
    if (!user) return { code: 'unknown.user', reason: `There is no user ${quote(name)}.` };
    if ((members.get(user.id) ?? 0) < minimum) {
      const role = minimum >= 30 ? 'a member with at least the Developer role' : 'a member';
      const reason = `${quote(user.name)} is not ${role} of the project. Add them first.`;
      return { code: 'conflict.not-member', reason };
    }
    ids.push(user.id);
  }
  return { ids };
}

/** The groups with these paths, or why one cannot be used. */
export function groupIds(
  names: readonly string[],
  { groups }: People,
): { ids: number[] } | Refusal {
  const ids: number[] = [];
  for (const name of names) {
    const group = groups.get(name.toLowerCase());
    if (!group) {
      const reason = `There is no group ${quote(name)}, or the token cannot see it.`;
      return { code: 'unknown.group', reason };
    }
    ids.push(group.id);
  }
  return { ids };
}

export const userName = ({ userNames }: People, id: number): string =>
  userNames.get(id) ?? `#${id}`;

export const groupName = ({ groupNames }: People, id: number): string =>
  groupNames.get(id) ?? `#${id}`;
