/**
 * Direct members of a group or project. Access that is inherited is left to the
 * group that gives it. Bots are never touched, nor is the user of the token,
 * and a group is never left without a person who owns it.
 */

import { MEMBER_LEVELS } from '../../config/shape.js';
import { isNamed, record } from '../../gitlab/body.js';
import { readGroup } from '../../gitlab/discover.js';
import { GitLabError } from '../../gitlab/errors.js';
import { printable, quote } from '../../report/format.js';
import type {
  Blocked,
  Grant,
  Planned,
  Reader,
  ResourceAdapter,
  Target,
  WriteFailure,
} from '../../types/index.js';
import { blockedOf, changeOf } from '../change.js';
import { accessOf, ancestorsOf, formOf, readAccess, sameAccess, widens } from '../grants.js';
import type { Access } from '../grants.js';
import { attempt } from '../write.js';

interface User {
  readonly id: number;
  readonly username: string;
  /** Whether the account is active: a blocked one cannot act on its access. */
  readonly active: boolean;
  /** Whether it is a bot, when GitLab said so. */
  readonly bot?: boolean;
}

interface Member extends Access, User {}

/**
 * A bot, or a user GitLab does not say it of and whose name is that of a bot.
 * Neither is ever touched or counted as a person.
 */
type Kind = 'bot' | 'unknown';

/** The members of a resource, and what is needed to judge a change. */
export interface MemberState {
  readonly direct: readonly Member[];
  /** By lowercase username, the declared users that are not direct members. */
  readonly users: ReadonlyMap<string, User>;
  readonly bots: ReadonlyMap<number, Kind>;
  /** The highest level a user gets from the groups above, and from which. */
  readonly inherited: ReadonlyMap<number, { readonly level: number; readonly group: string }>;
  /** Groups and projects below where a user that may be removed is a member. */
  readonly below: ReadonlyMap<number, readonly string[]>;
}

/** What a change of a member needs. */
export interface MemberWrite {
  readonly userId: number;
  /** Absent when the member is removed. */
  readonly after?: Access;
  readonly active: boolean;
}

const family = 'members';
const BOT_NAME = /^(?:project|group)_\d+_bot(?:_[0-9a-z]+)?$/;
const OWNER = MEMBER_LEVELS.owner;
/** Later than any date, for access that does not expire. */
const NEVER = '9999-99-99';

const baseOf = ({ kind, resource }: Target): string => `/${kind}s/${resource.id}/members`;

const userOf = (body: Record<string, unknown>): User => ({
  id: Number(body['id']),
  username: String(body['username']),
  active: body['state'] === 'active',
  ...(typeof body['bot'] === 'boolean' ? { bot: body['bot'] } : {}),
});

/** The members of a group or project, or those of them with these ids. */
export async function listMembers(reader: Reader, path: string, ids?: readonly number[]) {
  const query = ids ? { user_ids: ids.join(',') } : undefined;
  return (await reader.getAll(path, query)).map((item): Member => {
    const body = record(item, path);
    return { ...userOf(body), ...readAccess(body['access_level'], body['expires_at']) };
  });
}

/** An empty list for what the token cannot see, which is left out of a judgement. */
async function unlessHidden<Item>(list: Promise<Item[]>): Promise<Item[]> {
  try {
    return await list;
  } catch (error) {
    const hidden = error instanceof GitLabError && ['forbidden', 'not-found'].includes(error.kind);
    if (hidden) return [];
    throw error;
  }
}

/** The highest level each user gets from the groups above a path, as far as they can be seen. */
export async function inheritedBy(reader: Reader, fullPath: string, ids: readonly number[]) {
  const found = new Map<number, { level: number; group: string }>();
  if (ids.length === 0) return found;
  for (const group of ancestorsOf(fullPath)) {
    const members = readGroup(reader, group).then(({ id }) =>
      listMembers(reader, `/groups/${id}/members`, ids),
    );
    for (const member of await unlessHidden(members)) {
      if (member.level <= (found.get(member.id)?.level ?? 0)) continue;
      found.set(member.id, { level: member.level, group });
    }
  }
  return found;
}

/** Where users also have direct access below a group, which removing them keeps. */
async function accessBelow(reader: Reader, group: number, ids: readonly number[]) {
  const found = new Map<number, string[]>();
  if (ids.length === 0) return found;
  const listings = [
    ['groups', `/groups/${group}/descendant_groups`, {}, 'full_path'],
    [
      'projects',
      `/groups/${group}/projects`,
      { include_subgroups: true, with_shared: false },
      'path_with_namespace',
    ],
  ] as const;
  for (const [kind, path, query, name] of listings) {
    for (const item of await reader.getAll(path, query)) {
      const body = record(item, path);
      const members = `/${kind}/${Number(body['id'])}/members`;
      for (const { id } of await unlessHidden(listMembers(reader, members, ids))) {
        found.set(id, [...(found.get(id) ?? []), String(body[name])]);
      }
    }
  }
  return found;
}

const endOf = ({ expires }: Access): string => expires ?? NEVER;

/** The last day some owner of a list has, or an empty text when there is none. */
const latest = (owners: readonly Access[]): string =>
  owners.map(endOf).reduce((last, end) => (end > last ? end : last), '');

/** Whether a change takes ownership, or some of its time, from a person who has it. */
function takesOwnership(owner: Member, change: Planned<MemberWrite>): boolean {
  const { userId, after } = change.data;
  if (userId !== owner.id) return false;
  return !after || after.level < OWNER || endOf(after) < endOf(owner);
}

/**
 * Judge the whole set of changes over the people who own the group and whose
 * accounts are active. When none of them would be left, or the last day one of
 * them has would come earlier, none of the changes that take ownership is made.
 * Otherwise they are made after the others.
 */
function keepOwners(
  target: Target,
  { direct, bots }: MemberState,
  planned: readonly Planned<MemberWrite>[],
  blocked: Blocked[],
): Planned<MemberWrite>[] {
  const owners = direct.filter(
    (member) => member.level === OWNER && member.active && !bots.has(member.id),
  );
  const after = new Map(owners.map((owner) => [owner.id, owner as Access]));
  for (const { data } of planned) {
    if (!data.after) after.delete(data.userId);
    else if (data.active) after.set(data.userId, data.after);
  }
  const left = [...after.values()].filter((access) => access.level === OWNER);
  const orphaned = latest(left) < latest(owners);

  const kept: Planned<MemberWrite>[] = [];
  for (const item of planned) {
    const losing = owners.some((owner) => takesOwnership(owner, item));
    if (!losing) kept.push(item);
    else if (!orphaned) kept.push({ ...item, removal: true });
    else {
      const reason = 'The group would be left without an active person who owns it, or sooner.';
      const { key, to } = item.change;
      blocked.push(blockedOf(target, key, to, 'conflict.last-owner', reason));
    }
  }
  return kept;
}

/** Create the adapter. It remembers what each user is. */
export function membersAdapter(selfId: number): ResourceAdapter<MemberState, MemberWrite> {
  const known = new Map<number, Promise<Kind | undefined>>();
  const readKind = async (reader: Reader, user: User): Promise<Kind | undefined> => {
    let { bot } = user;
    if (bot === undefined) {
      try {
        const body = record(await reader.get(`/users/${user.id}`), '/users');
        if (typeof body['bot'] === 'boolean') bot = body['bot'];
      } catch (error) {
        const hidden =
          error instanceof GitLabError && ['forbidden', 'not-found'].includes(error.kind);
        if (!hidden) throw error;
      }
    }
    if (bot !== undefined) return bot ? 'bot' : undefined;
    return BOT_NAME.test(user.username) ? 'unknown' : undefined;
  };
  const kindOf = (reader: Reader, user: User): Promise<Kind | undefined> => {
    let found = known.get(user.id);
    if (!found) {
      found = readKind(reader, user);
      known.set(user.id, found);
    }
    return found;
  };
  const lookUp = async (reader: Reader, name: string): Promise<User | undefined> => {
    const found = await reader.get('/users', { username: name });
    const [first] = Array.isArray(found) ? found : [];
    if (first === undefined) return undefined;
    const body = record(first, '/users');
    return isNamed(body, name) ? userOf(body) : undefined;
  };

  return {
    family,

    async read(reader, target) {
      const declared = target.policy.members;
      const empty = new Map<never, never>();
      if (!declared) {
        return { direct: [], users: empty, bots: empty, inherited: empty, below: empty };
      }
      const direct = await listMembers(reader, baseOf(target));
      const byName = new Map(direct.map((member) => [member.username.toLowerCase(), member]));
      const users = new Map<string, User>();
      const wanted: User[] = [];
      for (const { name } of declared.entries) {
        const key = name.toLowerCase();
        const user = byName.get(key) ?? (await lookUp(reader, name));
        if (!user) continue;
        if (!byName.has(key)) users.set(key, user);
        wanted.push(user);
      }
      const bots = new Map<number, Kind>();
      for (const user of [...direct, ...users.values()]) {
        const kind = await kindOf(reader, user);
        if (kind) bots.set(user.id, kind);
      }
      const ids = wanted.map((user) => user.id);
      const inherited = await inheritedBy(reader, target.resource.fullPath, ids);
      const listed = new Set(ids);
      const removable =
        declared.mode === 'exact' && target.kind === 'group'
          ? direct.filter(({ id }) => !listed.has(id) && !bots.has(id) && id !== selfId)
          : [];
      const below = await accessBelow(
        reader,
        target.resource.id,
        removable.map((member) => member.id),
      );
      return { direct, users, bots, inherited, below };
    },

    plan(target: Target, state) {
      const declared = target.policy.members;
      const planned: Planned<MemberWrite>[] = [];
      const blocked: Blocked[] = [];
      if (!declared) return { planned, blocked };
      const { direct, users, bots, inherited, below } = state;
      const untouched = new Set(
        direct.filter(({ id }) => bots.get(id) === 'bot').map(({ id }) => id),
      );
      const unsure = 'GitLab does not say whether it is a bot, so it is left alone.';
      const named = new Set<number>();
      const self = 'It is the user of the token, which Kitsuform never changes.';

      const want = (grant: Grant) => {
        const key = grant.name.toLowerCase();
        const found = direct.find((member) => member.username.toLowerCase() === key);
        const user = found ?? users.get(key);
        const to = accessOf(grant);
        const stop = (code: Blocked['code'], reason: string) =>
          blocked.push(
            blockedOf(
              target,
              `${family}.${user?.username ?? grant.name}`,
              formOf(to),
              code,
              reason,
            ),
          );
        if (!user) {
          stop('unknown.user', `There is no user ${quote(grant.name)}.`);
          return;
        }
        named.add(user.id);
        const kind = bots.get(user.id);
        if (kind === 'bot') {
          untouched.add(user.id);
          return;
        }
        if (kind === 'unknown') {
          stop('unknown.user', unsure);
          return;
        }
        const above = inherited.get(user.id);
        if (above && to.level < above.level) {
          const level = String(formOf({ level: above.level, expires: null })['level']);
          const reason = `${quote(user.username)} is ${level} in the group ${quote(above.group)}, and cannot have less here.`;
          stop('conflict.inherited', reason);
          return;
        }
        if (found && sameAccess(found, to)) return;
        if (user.id === selfId) {
          stop('conflict.self', self);
          return;
        }
        const change = changeOf(
          target,
          `${family}.${user.username}`,
          found ? 'update' : 'create',
          found ? formOf(found) : null,
          formOf(to),
          widens(found, to) ? 'sensitive' : 'normal',
          user.active
            ? undefined
            : 'The account is not active, so it cannot use this access until it is.',
        );
        planned.push({
          change: { ...change, subjectId: user.id },
          data: { userId: user.id, after: to, active: user.active },
          identity: user.id,
        });
      };
      for (const grant of declared.entries) want(grant);

      for (const member of declared.mode === 'exact' ? direct : []) {
        if (named.has(member.id) || bots.get(member.id) === 'bot') continue;
        const key = `${family}.${member.username}`;
        if (member.id === selfId) {
          const reason = `${self} Add it to members to stop this message.`;
          blocked.push(blockedOf(target, key, null, 'conflict.self', reason));
          continue;
        }
        if (bots.has(member.id)) {
          blocked.push(blockedOf(target, key, null, 'unknown.user', unsure));
          continue;
        }
        const kept = below.get(member.id);
        const note = kept ? `Keeps direct access in ${kept.map(printable).join(', ')}.` : undefined;
        const from = formOf(member);
        const change = changeOf(target, key, 'delete', from, null, 'destructive', note);
        planned.push({
          change: { ...change, subjectId: member.id },
          data: { userId: member.id, active: member.active },
          removal: true,
          identity: member.id,
        });
      }

      const judged =
        target.kind === 'group' ? keepOwners(target, state, planned, blocked) : planned;
      judged.sort((left, right) => Number(!!left.removal) - Number(!!right.removal));
      return { planned: judged, blocked, ignoredBots: [...untouched] };
    },

    async apply({ writer, target }, planned) {
      const failures = new Map<string, WriteFailure>();
      const base = baseOf(target);
      for (const { change, data } of planned) {
        const { userId, after } = data;
        const failure = await attempt(() => {
          if (!after) return writer.delete(`${base}/${userId}`, { skip_subresources: true });
          const body = { access_level: after.level, expires_at: after.expires };
          return change.action === 'create'
            ? writer.post(base, { user_id: userId, ...body })
            : writer.put(`${base}/${userId}`, body);
        });
        if (failure) failures.set(change.id, failure);
      }
      return failures;
    },

    async verify(reader, target, planned) {
      const members = await listMembers(reader, baseOf(target));
      const mismatches = new Map<string, string>();
      for (const { change, data } of planned) {
        const held = members.find((member) => member.id === data.userId);
        if (data.after ? held && sameAccess(held, data.after) : !held) continue;
        const form = held ? printable(JSON.stringify(formOf(held))) : 'no such member';
        mismatches.set(change.id, `GitLab holds ${form}.`);
      }
      return mismatches;
    },
  };
}
