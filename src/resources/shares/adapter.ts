/**
 * The groups a group or project is shared with. GitLab cannot edit a share, so
 * a change removes it and shares again, and puts back what there was if the
 * second step fails.
 */

import { record } from '../../gitlab/body.js';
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
  /** Whether the group of a project forbids sharing its projects. */
  readonly locked: boolean;
  /** Whether only groups of the hierarchy of its top-level group can be invited. */
  readonly confined: boolean;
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

/** The id of a group, or `undefined` when the token cannot see one of that path. */
async function groupId(reader: Reader, path: string): Promise<number | undefined> {
  const address = `/groups/${encodeURIComponent(path)}`;
  try {
    return Number(record(await reader.get(address, { with_projects: false }), address)['id']);
  } catch (error) {
    const hidden = error instanceof GitLabError && ['forbidden', 'not-found'].includes(error.kind);
    if (hidden) return undefined;
    throw error;
  }
}

/** Whether the top-level group lets only its own groups be invited, as far as it can be seen. */
async function confinedBy(reader: Reader, root: string): Promise<boolean> {
  const address = `/groups/${encodeURIComponent(root)}`;
  try {
    const group = record(await reader.get(address, { with_projects: false }), address);
    return group['prevent_sharing_groups_outside_hierarchy'] === true;
  } catch (error) {
    const hidden = error instanceof GitLabError && ['forbidden', 'not-found'].includes(error.kind);
    if (hidden) return false;
    throw error;
  }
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
export function sharesAdapter(): ResourceAdapter<ShareState, ShareWrite> {
  /** Change a share that exists: remove it, share again, and undo if that fails. */
  async function replace(
    reader: Reader,
    writer: Writer,
    target: Target,
    { groupId: id, after, before }: Required<ShareWrite>,
  ): Promise<WriteFailure | undefined> {
    const find = async () =>
      (await listShares(reader, target)).find((entry) => entry.groupId === id);
    const holds = async (access: Access) => {
      const held = await find();
      return held !== undefined && sameAccess(held, access);
    };
    const removed = await confirm(
      () => writer.delete(`${resourceOf(target)}/share/${id}`),
      async () => (await find()) === undefined,
    );
    if (removed) return removed;
    const made = await confirm(
      () => share(writer, target, id, after),
      () => holds(after),
    );
    if (!made) return undefined;
    const restored = await confirm(
      () => share(writer, target, id, before),
      () => holds(before),
    );
    const state = restored
      ? 'It could not be put back: the group no longer has access.'
      : 'What there was before was put back.';
    return { code: made.code, message: `${made.message} ${state}` };
  }

  return {
    family,

    async read(reader, target) {
      const declared = target.policy.shared_with;
      if (!declared) return { held: [], ids: new Map(), locked: false, confined: false };
      const held = await listShares(reader, target);
      const ids = new Map<string, number>();
      for (const { name } of declared.entries) {
        const key = name.toLowerCase();
        if (held.some((entry) => entry.path.toLowerCase() === key)) continue;
        const id = await groupId(reader, name);
        if (id !== undefined) ids.set(key, id);
      }
      let locked = false;
      if (target.kind === 'project') {
        const path = `/groups/${target.resource.namespaceId}`;
        const group = record(await reader.get(path, { with_projects: false }), path);
        locked = group['share_with_group_lock'] === true;
      }
      const root = rootOf(target.resource.fullPath);
      const outside = declared.entries.some(({ name }) => rootOf(name) !== root);
      const confined = outside && (await confinedBy(reader, root));
      return { held, ids, locked, confined };
    },

    plan(target: Target, { held, ids, locked, confined }) {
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
        if (confined && rootOf(lower) !== rootOf(target.resource.fullPath)) {
          stop(
            'conflict.sharing-locked',
            'The top-level group only lets groups of its own hierarchy be invited ("prevent_outside_sharing").',
          );
          continue;
        }
        const id = found?.groupId ?? ids.get(lower);
        if (id === undefined) {
          stop('unknown.group', `There is no group ${quote(grant.name)} that the token can see.`);
          continue;
        }
        const change = changeOf(
          target,
          key,
          found ? 'update' : 'create',
          found ? formOf(found) : null,
          formOf(to),
          'sensitive',
          found ? 'The group loses access for a moment while it is shared again.' : undefined,
        );
        const data = { groupId: id, after: to, ...(found ? { before: found } : {}) };
        planned.push({ change, data, identity: id });
      }

      for (const entry of declared.mode === 'exact' ? held : []) {
        if (named.has(entry.path.toLowerCase())) continue;
        const key = `${family}.${entry.path}`;
        const change = changeOf(target, key, 'delete', formOf(entry), null, 'destructive');
        const data = { groupId: entry.groupId };
        planned.push({ change, data, removal: true, identity: entry.groupId });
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
