/**
 * The groups a group or project is shared with. GitLab cannot edit a share, so
 * a change removes it and shares again, and puts back what there was if the
 * second step fails.
 */

import { MEMBER_LEVELS } from '../../config/shape.js';
import { record } from '../../gitlab/body.js';
import { groupAttributes, readGroup } from '../../gitlab/discover.js';
import { GitLabError } from '../../gitlab/errors.js';
import { printable, quote } from '../../report/format.js';
import type {
  Blocked,
  Planned,
  Reader,
  ResourceAdapter,
  Target,
  WriteFailure,
  Writer,
} from '../../types/index.js';
import { blockedOf, changeOf } from '../change.js';
import { accessOf, ancestorsOf, formOf, readAccess, sameAccess } from '../grants.js';
import type { Access } from '../grants.js';
import { inheritedBy, listMembers } from '../members/adapter.js';
import { attempt, confirm } from '../write.js';

interface Share extends Access {
  readonly groupId: number;
  readonly path: string;
}

/** What a resource is shared with, and what is needed to share it. */
export interface ShareState {
  readonly held: readonly Share[];
  /** By lowercase path, the id of each declared group that it is not shared with. */
  readonly ids: ReadonlyMap<string, number>;
  /** By lowercase path, why a declared path finds no group, when GitLab says more. */
  readonly unfound: ReadonlyMap<string, string>;
  /** Whether the group of a project forbids sharing its projects. */
  readonly locked: boolean;
  /**
   * Whether only groups of the hierarchy of its top-level group can be invited;
   * absent when that group cannot be read.
   */
  readonly confined?: boolean;
  /** By group id, why changing its share could take away the access of the token. */
  readonly risky: ReadonlyMap<number, string>;
}

/** What a change of a share needs. */
export interface ShareWrite {
  readonly groupId: number;
  /** Absent when the share is removed. */
  readonly after?: Access;
  /** What there was, to put it back. */
  readonly before?: Access;
}

const family = 'shared_with';

const resourceOf = ({ kind, resource }: Target): string => `/${kind}s/${resource.id}`;

/** The top-level group of a path, without regard to case. */
const rootOf = (path: string): string => (path.split('/')[0] ?? '').toLowerCase();

async function listShares(reader: Reader, target: Target): Promise<Share[]> {
  const path = resourceOf(target);
  const query = target.kind === 'group' ? { with_projects: false } : undefined;
  const body = record(await reader.get(path, query), path);
  const shares = body['shared_with_groups'];
  return (Array.isArray(shares) ? shares : []).map((item) => {
    const share = record(item, path);
    return {
      groupId: Number(share['group_id']),
      path: String(share['group_full_path']),
      ...readAccess(share['group_access_level'], share['expires_at']),
    };
  });
}

const isHidden = (error: unknown): error is GitLabError =>
  error instanceof GitLabError && ['forbidden', 'not-found'].includes(error.kind);

/** Whether the top-level group lets only its own groups be invited. */
async function confinedBy(reader: Reader, root: string): Promise<boolean | undefined> {
  try {
    const group = await groupAttributes(reader, root);
    return group['prevent_sharing_groups_outside_hierarchy'] === true;
  } catch (error) {
    if (isHidden(error)) return undefined;
    throw error;
  }
}

/** Whether a user is a member of a group, directly or from above; absent when unknown. */
async function memberOf(reader: Reader, group: number, user: number): Promise<boolean | undefined> {
  try {
    await readGroup(reader, group);
  } catch (error) {
    if (isHidden(error)) return undefined;
    throw error;
  }
  try {
    await reader.get(`/groups/${group}/members/all/${user}`);
    return true;
  } catch (error) {
    if (isHidden(error)) return error.kind === 'not-found' ? false : undefined;
    throw error;
  }
}

/**
 * Which of these shares could be what gives the token its access: those of a
 * group its user is a member of, unless it manages the group or project by a
 * membership of its own.
 */
async function riskyShares(
  reader: Reader,
  target: Target,
  shares: readonly Share[],
  selfId: number,
): Promise<Map<number, string>> {
  const risky = new Map<number, string>();
  if (shares.length === 0) return risky;
  const role = target.kind === 'group' ? 'owner' : 'maintainer';
  const direct = await listMembers(reader, `${resourceOf(target)}/members`, [selfId]);
  const above = await inheritedBy(reader, target.resource.fullPath, [selfId]);
  const own = Math.max(above.get(selfId)?.level ?? 0, ...direct.map((member) => member.level));
  if (own >= MEMBER_LEVELS[role]) return risky;
  const byHand = `Give the user of the token the role ${role} here itself, or change the share by hand.`;
  for (const { groupId: id } of shares) {
    const member = await memberOf(reader, id, selfId);
    if (member === false) continue;
    const why =
      member === true
        ? 'The token may get its access here through this group.'
        : 'It cannot be known whether the token gets its access here through this group.';
    risky.set(id, `${why} ${byHand}`);
  }
  return risky;
}

/** Share a group or project with a group. */
function share(writer: Writer, target: Target, id: number, { level, expires }: Access) {
  return writer.post(`${resourceOf(target)}/share`, {
    group_id: id,
    group_access: level,
    ...(expires === null ? {} : { expires_at: expires }),
  });
}

/** Create the adapter. */
export function sharesAdapter(selfId: number): ResourceAdapter<ShareState, ShareWrite> {
  /** Change a share that exists: remove it, share again, and undo if that fails. */
  async function replace(
    reader: Reader,
    writer: Writer,
    target: Target,
    { groupId: id, after, before }: Required<ShareWrite>,
  ): Promise<WriteFailure | undefined> {
    const find = async () =>
      (await listShares(reader, target)).find((entry) => entry.groupId === id);
    /** What is held now, said after a failure. */
    const now = async (): Promise<string> => {
      let held: Share | undefined;
      try {
        held = await find();
      } catch {
        return 'What GitLab holds now could not be read; check it.';
      }
      if (!held) return 'The group now has no access.';
      if (sameAccess(held, after)) return 'GitLab holds the new access.';
      if (sameAccess(held, before)) return 'GitLab holds what there was before.';
      return `GitLab holds another access: ${printable(JSON.stringify(formOf(held)))}.`;
    };
    const failed = async ({ code, message }: WriteFailure): Promise<WriteFailure> => ({
      code,
      message: `${message} ${await now()}`,
    });
    /** Nothing is removed that could not be shared again. */
    try {
      await readGroup(reader, id);
    } catch (error) {
      if (!(error instanceof GitLabError)) throw error;
      const message = `The group to share with cannot be read, so the share was left as it is. ${error.message}`;
      return { code: `gitlab.${error.kind}`, message, blocked: true };
    }
    const removed = await confirm(
      () => writer.delete(`${resourceOf(target)}/share/${id}`),
      async () => (await find()) === undefined,
    );
    if (removed) return failed(removed);
    const made = await confirm(
      () => share(writer, target, id, after),
      async () => {
        const held = await find();
        return held !== undefined && sameAccess(held, after);
      },
    );
    if (!made) return undefined;
    /** The answer does not matter: what is read afterwards decides what is said. */
    await attempt(() => share(writer, target, id, before));
    return failed(made);
  }

  return {
    family,

    async read(reader, target) {
      const declared = target.policy.shared_with;
      const ids = new Map<string, number>();
      const unfound = new Map<string, string>();
      if (!declared) return { held: [], ids, unfound, locked: false, risky: new Map() };
      const held = await listShares(reader, target);
      for (const { name } of declared.entries) {
        const key = name.toLowerCase();
        if (held.some((entry) => entry.path.toLowerCase() === key)) continue;
        try {
          ids.set(key, (await readGroup(reader, name)).id);
        } catch (error) {
          if (!isHidden(error)) throw error;
          if (error.status === undefined) unfound.set(key, error.message);
        }
      }
      let locked = false;
      if (target.kind === 'project') {
        const path = `/groups/${target.resource.namespaceId}`;
        const group = record(await reader.get(path, { with_projects: false }), path);
        locked = group['share_with_group_lock'] === true;
      }
      const root = rootOf(target.resource.fullPath);
      const outside = declared.entries.some(({ name }) => rootOf(name) !== root);
      const confined = outside ? await confinedBy(reader, root) : false;
      const asked = new Map(declared.entries.map((grant) => [grant.name.toLowerCase(), grant]));
      const touched = held.filter((entry) => {
        const grant = asked.get(entry.path.toLowerCase());
        return grant ? !sameAccess(entry, accessOf(grant)) : declared.mode === 'exact';
      });
      const risky = await riskyShares(reader, target, touched, selfId);
      const known = confined === undefined ? {} : { confined };
      return { held, ids, unfound, locked, risky, ...known };
    },

    plan(target: Target, { held, ids, unfound, locked, confined, risky }) {
      const declared = target.policy.shared_with;
      const planned: Planned<ShareWrite>[] = [];
      const blocked: Blocked[] = [];
      if (!declared) return { planned, blocked };
      const own = [...ancestorsOf(target.resource.fullPath), target.resource.fullPath].map((path) =>
        path.toLowerCase(),
      );
      const named = new Set<string>();

      for (const grant of declared.entries) {
        const lower = grant.name.toLowerCase();
        named.add(lower);
        const found = held.find((entry) => entry.path.toLowerCase() === lower);
        const to = accessOf(grant);
        const key = `${family}.${found?.path ?? grant.name}`;
        const stop = (code: Blocked['code'], reason: string) =>
          blocked.push(blockedOf(target, key, formOf(to), code, reason));
        if (own.includes(lower)) {
          stop('conflict.own-group', 'It cannot be shared with its own group or one above it.');
          continue;
        }
        if (found && sameAccess(found, to)) continue;
        if (locked) {
          stop(
            'conflict.sharing-locked',
            'Its group does not let its projects be shared ("lock_sharing").',
          );
          continue;
        }
        const outside = rootOf(lower) !== rootOf(target.resource.fullPath);
        if (outside && confined === true) {
          stop(
            'conflict.sharing-locked',
            'The top-level group only lets groups of its own hierarchy be invited ("prevent_outside_sharing").',
          );
          continue;
        }
        if (outside && confined === undefined && found) {
          stop(
            'conflict.sharing-locked',
            'The top-level group cannot be read, so it is not known whether the group could be invited again. The share is left as it is.',
          );
          continue;
        }
        const id = found?.groupId ?? ids.get(lower);
        if (id === undefined) {
          const reason = `There is no group ${quote(grant.name)} that the token can see.`;
          stop('unknown.group', unfound.get(lower) ?? reason);
          continue;
        }
        const danger = found && risky.get(found.groupId);
        if (danger) {
          stop('conflict.self', danger);
          continue;
        }
        const change = changeOf(
          target,
          key,
          found ? 'update' : 'create',
          found ? formOf(found) : null,
          formOf(to),
          found ? 'destructive' : 'sensitive',
          found ? 'The group loses access for a moment while it is shared again.' : undefined,
        );
        const data = { groupId: id, after: to, ...(found ? { before: found } : {}) };
        planned.push({ change: { ...change, subjectId: id }, data, identity: id });
      }

      for (const entry of declared.mode === 'exact' ? held : []) {
        if (named.has(entry.path.toLowerCase())) continue;
        const key = `${family}.${entry.path}`;
        const danger = risky.get(entry.groupId);
        if (danger) {
          blocked.push(blockedOf(target, key, null, 'conflict.self', danger));
          continue;
        }
        const change = changeOf(target, key, 'delete', formOf(entry), null, 'destructive');
        planned.push({
          change: { ...change, subjectId: entry.groupId },
          data: { groupId: entry.groupId },
          removal: true,
          identity: entry.groupId,
        });
      }
      return { planned, blocked };
    },

    async apply({ reader, writer, target }, planned) {
      const failures = new Map<string, WriteFailure>();
      for (const { change, data } of planned) {
        const { groupId: id, after, before } = data;
        let failure: WriteFailure | undefined;
        if (!after) {
          failure = await attempt(() => writer.delete(`${resourceOf(target)}/share/${id}`));
        } else if (!before) {
          failure = await attempt(() => share(writer, target, id, after));
        } else {
          failure = await replace(reader, writer, target, { groupId: id, after, before });
          /** Every step was read back, so nothing is left to decide. */
          if (failure) failure = { ...failure, uncertain: false };
        }
        if (failure) failures.set(change.id, failure);
      }
      return failures;
    },

    async verify(reader, target, planned) {
      const shares = await listShares(reader, target);
      const mismatches = new Map<string, string>();
      for (const { change, data } of planned) {
        const held = shares.find((entry) => entry.groupId === data.groupId);
        if (data.after ? held && sameAccess(held, data.after) : !held) continue;
        const form = held ? printable(JSON.stringify(formOf(held))) : 'no such share';
        mismatches.set(change.id, `GitLab holds ${form}.`);
      }
      return mismatches;
    },
  };
}
