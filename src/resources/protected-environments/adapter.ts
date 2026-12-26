/**
 * The protected environments of a project, a feature of GitLab Premium. An
 * environment is changed in place, entry by entry, and never unprotected to
 * protect it again.
 */

import { KitsuformError } from '../../errors.js';
import { record } from '../../gitlab/body.js';
import { printable, quote } from '../../report/format.js';
import type {
  AccessEntry,
  Blocked,
  EnvironmentRule,
  People,
  Planned,
  Reader,
  Refusal,
  ResourceAdapter,
  Risk,
  Target,
  WriteFailure,
  Warning,
} from '../../types/index.js';
import { blockedOf, changeOf, pinsOf } from '../change.js';
import { LEVELS, isRole, levelName, width } from '../levels.js';
import { NOBODY, groupIds, groupName, readPeople, userIds, userName } from '../people.js';
import { isUnlicensed, unlessUnoffered, unofferedReason } from '../premium.js';
import { attempt } from '../write.js';

/** Who one entry of an environment lets deploy or approve. */
export interface Grantee {
  readonly kind: 'level' | 'user' | 'group' | 'unknown';
  /** The role level, or the id of the user or group. */
  readonly value: number;
  /** Approvals needed from it. */
  readonly required?: number;
}

/** An entry as GitLab holds it. */
export interface HeldGrantee extends Grantee {
  readonly id: number;
  /** Whether it takes in more than the plain form does, such as inherited members. */
  readonly inherited: boolean;
}

/** A protected environment as GitLab holds it. */
export interface HeldEnvironment {
  readonly name: string;
  readonly deploy: readonly HeldGrantee[];
  readonly approvals: readonly HeldGrantee[];
}

/** The protected environments of a project, with what is needed to compare them. */
export interface EnvironmentState {
  /** Absent when GitLab does not offer them. */
  readonly environments?: readonly HeldEnvironment[];
  readonly people: People;
}

/** What changes one list of an environment. */
interface Edit {
  /** What the list holds once written. */
  readonly after: readonly Grantee[];
  readonly added: readonly Grantee[];
  readonly updated: readonly HeldGrantee[];
  readonly removed: readonly HeldGrantee[];
  /** Held groups that stay and also let in the members they inherit. */
  readonly inherited: readonly HeldGrantee[];
}

/** What a change of an environment needs. */
export interface EnvironmentWrite {
  readonly name: string;
  readonly deploy?: Edit;
  readonly approvals?: Edit;
}

const family = 'protected_environments';
const DEVELOPER = 30;
const SIDES = ['deploy', 'approvals'] as const;

function granteeOf(value: unknown, path: string, counted: boolean): HeldGrantee {
  const body = record(value, path);
  const { user_id, group_id, access_level, access_level_description } = body;
  const found: Pick<Grantee, 'kind' | 'value'> =
    typeof user_id === 'number'
      ? { kind: 'user', value: user_id }
      : typeof group_id === 'number'
        ? { kind: 'group', value: group_id }
        : isRole(access_level, access_level_description)
          ? { kind: 'level', value: access_level }
          : { kind: 'unknown', value: Number(body['id']) };
  return {
    id: Number(body['id']),
    ...found,
    ...(counted ? { required: Number(body['required_approvals'] ?? 1) } : {}),
    inherited: Number(body['group_inheritance_type'] ?? 0) !== 0,
  };
}

/** The protected environments of a project. */
export async function listEnvironments(reader: Reader, id: number): Promise<HeldEnvironment[]> {
  const path = `/projects/${id}/protected_environments`;
  return (await reader.getAll(path)).map((item) => {
    const body = record(item, path);
    const entries = (key: string, counted: boolean) => {
      const held = body[key];
      if (!Array.isArray(held)) {
        const message = `GET ${path}: GitLab did not return "${key}" of an environment.`;
        throw new KitsuformError(message, 'gitlab.unreadable', 4);
      }
      return held.map((entry) => granteeOf(entry, path, counted));
    };
    return {
      name: String(body['name']),
      deploy: entries('deploy_access_levels', false),
      approvals: entries('approval_rules', true),
    };
  });
}

/** One entry in the words of the policy file. */
function entryOf({ kind, value, required }: Grantee, people: People): AccessEntry {
  const who =
    kind === 'user'
      ? { user: userName(people, value) }
      : kind === 'group'
        ? { group: groupName(people, value) }
        : kind === 'level'
          ? { level: levelName([value]) as NonNullable<AccessEntry['level']> }
          : {};
  return { ...who, ...(required === undefined ? {} : { required }) };
}

/** An environment in the words of the policy file, its lists in a steady order. */
export function formOfEnvironment(
  name: string,
  deploy: readonly Grantee[],
  approvals: readonly Grantee[],
  people: People,
) {
  const list = (entries: readonly Grantee[]) =>
    entries
      .map((entry) => entryOf(entry, people))
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b), 'en'));
  return { name, deploy: list(deploy), approvals: list(approvals) };
}

/** The entries a policy asks for, or why one cannot be had. */
function granteesOf(
  entries: readonly AccessEntry[],
  people: People,
): { wanted: Grantee[] } | Refusal {
  const wanted: Grantee[] = [];
  for (const { level, user, group, required } of entries) {
    const found =
      user !== undefined
        ? userIds([user], people, DEVELOPER)
        : group !== undefined
          ? groupIds([group], people)
          : { ids: [LEVELS[level!]] };
    if ('code' in found) return found;
    const kind = user !== undefined ? 'user' : group !== undefined ? 'group' : 'level';
    const [value = 0] = found.ids;
    const entry: Grantee = { kind, value, ...(required === undefined ? {} : { required }) };
    /** Two names of one user or group ask for the higher count. */
    const at = wanted.findIndex((other) => sameWho(other, entry));
    if (at < 0) wanted.push(entry);
    else if ((required ?? 0) > (wanted[at]!.required ?? 0)) wanted[at] = entry;
  }
  return { wanted };
}

const sameWho = (left: Grantee, right: Grantee): boolean =>
  left.kind === right.kind && left.value === right.value;

/** What turns the held entries of one list into those asked for. */
function editOf(held: readonly HeldGrantee[], wanted: readonly Grantee[]): Edit {
  const kept = new Set<HeldGrantee>();
  const added: Grantee[] = [];
  const updated: HeldGrantee[] = [];
  for (const entry of wanted) {
    const free = held.filter((item) => !kept.has(item) && sameWho(item, entry));
    const found = free.find((item) => !item.inherited) ?? free[0];
    if (!found) {
      added.push(entry);
      continue;
    }
    kept.add(found);
    if (found.required !== entry.required) {
      updated.push({
        ...found,
        ...(entry.required === undefined ? {} : { required: entry.required }),
      });
    }
  }
  return {
    after: wanted,
    added,
    updated,
    removed: held.filter((item) => !kept.has(item)),
    inherited: [...kept].filter((item) => item.kind === 'group' && item.inherited),
  };
}

const changes = ({ added, updated, removed }: Edit): boolean =>
  added.length + updated.length + removed.length > 0;

/** Whether more may deploy, or fewer approvals are needed. */
function riskOf(held: HeldEnvironment, deploy?: Edit, approvals?: Edit): Risk {
  const roles = (entries: readonly Grantee[]) =>
    entries.filter((entry) => entry.kind === 'level').map((entry) => entry.value);
  const more =
    deploy !== undefined &&
    (deploy.added.some((entry) => entry.kind !== 'level') ||
      width(roles(deploy.after)) > width(roles(held.deploy)));
  const fewer =
    approvals !== undefined &&
    held.approvals.some((entry) => {
      const left = approvals.after.find((item) => sameWho(item, entry));
      return (left?.required ?? 0) < (entry.required ?? 0);
    });
  return more || fewer ? 'sensitive' : 'normal';
}

/** Whether an entry cannot be written back as it is once it is gone. */
const lost = (entry: HeldGrantee): boolean => entry.kind === 'unknown' || entry.inherited;

const KEPT =
  'The environment holds entries that the policy cannot express, such as inherited groups, and they would be removed. Change it by hand.';

const targetOf = ({ kind, value, required }: Grantee): Record<string, number> => ({
  [kind === 'level' ? 'access_level' : `${kind}_id`]: value,
  ...(required === undefined ? {} : { required_approvals: required }),
});

/** The items of one list to send: what is added first, what is destroyed last. */
const itemsOf = ({ added, updated, removed }: Edit): Record<string, unknown>[] => [
  ...added.map(targetOf),
  ...updated.map((entry) => ({ id: entry.id, ...targetOf(entry) })),
  ...removed.map(({ id }) => ({ id, _destroy: true })),
];

const ATTRIBUTES = { deploy: 'deploy_access_levels', approvals: 'approval_rules' } as const;

const bodyOf = (data: EnvironmentWrite): Record<string, unknown> =>
  Object.fromEntries(
    SIDES.flatMap((side) => {
      const edit = data[side];
      return edit && changes(edit) ? [[ATTRIBUTES[side], itemsOf(edit)]] : [];
    }),
  );

/** Whether a list holds exactly these entries. */
const holds = (held: readonly HeldGrantee[], wanted: readonly Grantee[]): boolean =>
  !changes(editOf(held, wanted));

/** The ids one state of an environment names. */
function pins(place: string, deploy: readonly Grantee[], approvals: readonly Grantee[]): string[] {
  const list = (side: string, entries: readonly Grantee[]) => {
    const of = (kind: Grantee['kind']) =>
      entries.filter((entry) => entry.kind === kind).map((entry) => entry.value);
    return pinsOf(`${place}.${side}`, { users: of('user'), groups: of('group') });
  };
  return [...list('deploy', deploy), ...list('approvals', approvals)];
}

/** Create the adapter. */
export function protectedEnvironmentsAdapter(): ResourceAdapter<
  EnvironmentState,
  EnvironmentWrite
> {
  return {
    family,

    async read(reader, { resource: project, policy }) {
      const declared = policy.protected_environments ?? [];
      if (declared.length === 0) return { environments: [], people: NOBODY };
      const environments = await unlessUnoffered(() => listEnvironments(reader, project.id));
      if (!environments) return { people: NOBODY };
      const entries = declared.flatMap((rule) => [
        ...(rule.deploy ?? []),
        ...(rule.approvals ?? []),
      ]);
      const held = environments
        .filter((environment) => declared.some((rule) => rule.name === environment.name))
        .flatMap((environment) => [...environment.deploy, ...environment.approvals]);
      const ids = (kind: Grantee['kind']) =>
        held.filter((entry) => entry.kind === kind).map((entry) => entry.value);
      const people = await readPeople(reader, project.id, {
        users: entries.flatMap(({ user }) => (user === undefined ? [] : [user])),
        groups: entries.flatMap(({ group }) => (group === undefined ? [] : [group])),
        userIds: ids('user'),
        groupIds: ids('group'),
        shares: policy.shared_with?.entries.map((entry) => entry.name),
      });
      return { environments, people };
    },

    plan(target: Target, { environments, people }, instance) {
      const planned: Planned<EnvironmentWrite>[] = [];
      const blocked: Blocked[] = [];
      const warnings: Warning[] = [];
      const rules: readonly EnvironmentRule[] = target.policy.protected_environments ?? [];
      if (!environments || (rules.length > 0 && isUnlicensed(instance))) {
        const reason = unofferedReason('protected environments', instance);
        const to = rules.map((rule) => rule.name);
        blocked.push(blockedOf(target, family, to, 'unavailable.setting', reason));
        return { planned, blocked };
      }
      for (const declared of rules) {
        const { name } = declared;
        const key = `${family}.${name}`;
        const absent = declared.state === 'absent';
        const stop = ({ code, reason }: Refusal) =>
          blocked.push(blockedOf(target, key, absent ? null : declared, code, reason));
        const current = environments.find((environment) => environment.name === name);
        const form = (held: HeldEnvironment) =>
          formOfEnvironment(name, held.deploy, held.approvals, people);
        if (absent) {
          if (!current) continue;
          if ([...current.deploy, ...current.approvals].some(lost)) {
            stop({ code: 'conflict.access-levels', reason: KEPT });
            continue;
          }
          const change = changeOf(target, key, 'delete', form(current), null, 'sensitive');
          const pinned = pins('from', current.deploy, current.approvals);
          planned.push({ change, data: { name }, removal: true, identity: current, pinned });
          continue;
        }
        if (!current && !declared.deploy) {
          stop({ code: 'incomplete.rule', reason: 'A new protected environment needs "deploy".' });
          continue;
        }
        const edits: Partial<Record<(typeof SIDES)[number], Edit>> = {};
        let refused: Refusal | undefined;
        for (const side of SIDES) {
          const entries = declared[side];
          if (!entries) continue;
          const asked = granteesOf(entries, people);
          if ('code' in asked) refused ??= asked;
          else edits[side] = editOf(current?.[side] ?? [], asked.wanted);
        }
        if (refused) {
          stop(refused);
          continue;
        }
        for (const { value } of Object.values(edits).flatMap((edit) => edit.inherited)) {
          const group = quote(groupName(people, value));
          warnings.push({
            code: 'environment.inherited-members',
            message: `${target.resource.fullPath}: in protected environment ${quote(name)}, the group ${group} also lets in the members it inherits, which the policy cannot express.`,
          });
        }
        if (current && !Object.values(edits).some(changes)) continue;
        if (Object.values(edits).some((edit) => edit.removed.some(lost))) {
          stop({ code: 'conflict.access-levels', reason: KEPT });
          continue;
        }
        const { deploy, approvals } = edits;
        const next = {
          deploy: deploy?.after ?? current?.deploy ?? [],
          approvals: approvals?.after ?? current?.approvals ?? [],
        };
        const to = formOfEnvironment(name, next.deploy, next.approvals, people);
        const change = current
          ? changeOf(target, key, 'update', form(current), to, riskOf(current, deploy, approvals))
          : changeOf(target, key, 'create', null, to);
        planned.push({
          change,
          data: { name, ...edits },
          identity: [current ?? null, deploy?.after, approvals?.after],
          pinned: [
            ...(current ? pins('from', current.deploy, current.approvals) : []),
            ...pins('to', next.deploy, next.approvals),
          ],
        });
      }
      planned.sort((left, right) => Number(!!left.removal) - Number(!!right.removal));
      return { planned, blocked, warnings };
    },

    async apply({ writer, target }, planned) {
      const failures = new Map<string, WriteFailure>();
      const base = `/projects/${target.resource.id}/protected_environments`;
      for (const { change, data } of planned) {
        const path = `${base}/${encodeURIComponent(data.name)}`;
        const failure = await attempt(() => {
          if (change.action === 'delete') return writer.delete(path);
          if (change.action === 'update') {
            return writer.put(path, { name: data.name, ...bodyOf(data) });
          }
          return writer.post(base, { name: data.name, ...bodyOf(data) });
        });
        if (failure) failures.set(change.id, failure);
      }
      return failures;
    },

    async verify(reader, { resource: project }, planned) {
      const environments = await listEnvironments(reader, project.id);
      const mismatches = new Map<string, string>();
      for (const { change, data } of planned) {
        const held = environments.find((environment) => environment.name === data.name);
        const removed = change.action === 'delete';
        const asked =
          held !== undefined &&
          SIDES.every((side) => {
            const edit = data[side];
            return !edit || holds(held[side], edit.after);
          });
        if (removed ? !held : asked) continue;
        const form = held
          ? printable(
              JSON.stringify(formOfEnvironment(data.name, held.deploy, held.approvals, NOBODY)),
            )
          : 'no protection';
        mismatches.set(change.id, `GitLab holds ${form}.`);
      }
      return mismatches;
    },
  };
}
