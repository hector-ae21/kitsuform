/** Protected branches. A rule is changed in place, never removed and made again. */

import { record } from '../../gitlab/body.js';
import { GitLabError } from '../../gitlab/errors.js';
import { mayBeOlderThan } from '../../gitlab/instance.js';
import { isUnlicensed } from '../premium.js';
import { printable, quote } from '../../report/format.js';
import type {
  Blocked,
  BranchRule,
  DeployKeyRule,
  People,
  Planned,
  Reader,
  Refusal,
  ResourceAdapter,
  Risk,
  Target,
  WriteFailure,
  Writer,
} from '../../types/index.js';
import { blockedOf, changeOf, pinsOf } from '../change.js';
import { deployKeyOf, listKeys } from '../deploy-keys/adapter.js';
import type { DeployKey } from '../deploy-keys/adapter.js';
import { fingerprintOf } from '../deploy-keys/public-key.js';
import { accessBody, accessChanges, formOfSide, namedIn, premiumNeed, sideFor } from '../access.js';
import { LEVELS, allowing, hasPeople, rolesOnly, sameSide, sideOf, widened } from '../levels.js';
import type { Side } from '../levels.js';
import { NOBODY, readPeople } from '../people.js';
import { attempt } from '../write.js';

/** A protected branch as GitLab holds it, or as it should be. */
export interface Rule {
  readonly name: string;
  readonly push: Side;
  readonly merge: Side;
  readonly force: boolean;
  /** Set by a group, so a project cannot change it. */
  readonly inherited: boolean;
  /** Whether it holds protections that reports cannot show, such as who may remove it. */
  readonly hidden?: boolean;
}

/** The rules of a project, and its deploy keys when a rule involves them. */
export interface BranchState {
  readonly rules: readonly Rule[];
  readonly keys: readonly DeployKey[];
  readonly people: People;
}

/** What a change of a rule needs. */
export interface BranchWrite {
  readonly name: string;
  /** Absent when the rule is removed. */
  readonly after?: Rule;
  /** Present when lists of access are written, which changes the entries one by one. */
  readonly listed?: { readonly before?: Rule };
}

const UPDATE = `mutation($input: BranchRuleUpdateInput!) {
  branchRuleUpdate(input: $input) { errors }
}` as const;

const RULE_IDS = `query($path: ID!, $after: String) {
  project(fullPath: $path) {
    fullPath
    branchRules(first: 100, after: $after) {
      nodes { id name }
      pageInfo { hasNextPage endCursor }
    }
  }
}` as const;

const ruleFamily = 'protected_branches';

/**
 * The first version of Community Edition known to keep the deploy keys of a
 * rule it creates. An older one ignores them and answers success.
 */
export const KEYS_AT_CREATION = '18.11.0';

/** Whether who may remove a protection is anything but the default of GitLab. */
function restricts(body: Record<string, unknown>): boolean {
  const held = body['unprotect_access_levels'];
  if (held === undefined) return false;
  const side = sideOf(held);
  const { roles, keys, other } = side;
  return (
    other || hasPeople(side) || keys.length > 0 || roles.some((role) => role !== LEVELS.maintainers)
  );
}

/** Whether removing a rule would lose something a report does not show. */
const unshown = ({ push, merge, hidden }: Rule): boolean =>
  push.other ||
  merge.other ||
  hasPeople(push) ||
  hasPeople(merge) ||
  merge.keys.length > 0 ||
  hidden === true;

/** The fingerprints of the keys that may push, so that a key is not another by its title. */
const fingerprints = (rule: Rule, keys: readonly DeployKey[]): string[] =>
  rule.push.keys.map((id) => keys.find((key) => key.id === id)?.fingerprint ?? `#${id}`).sort();

/** The protected branches of a project. */
export async function listRules(reader: Reader, id: number): Promise<Rule[]> {
  const path = `/projects/${id}/protected_branches`;
  return (await reader.getAll(path)).map((item) => {
    const body = record(item, path);
    return {
      name: String(body['name']),
      push: sideOf(body['push_access_levels']),
      merge: sideOf(body['merge_access_levels']),
      force: body['allow_force_push'] === true,
      inherited: body['inherited'] === true,
      hidden: body['code_owner_approval_required'] === true || restricts(body),
    };
  });
}

/** The users, groups and keys of one state of a rule, by id. */
const pins = (place: string, rule: Rule, keys: readonly DeployKey[]): string[] => [
  ...pinsOf(`${place}.push`, { ...rule.push, keys: fingerprints(rule, keys) }),
  ...pinsOf(`${place}.merge`, { users: rule.merge.users, groups: rule.merge.groups }),
];

function same(left: Rule, right: Rule): boolean {
  return (
    sameSide(left.push, right.push) &&
    sameSide(left.merge, right.merge) &&
    left.force === right.force
  );
}

/** The rule in the words of the policy file. */
function formOf(rule: Rule, keys: readonly DeployKey[], people: People): Record<string, unknown> {
  return {
    push: formOfSide(rule.push, people),
    merge: formOfSide(rule.merge, people),
    allow_force_push: rule.force,
    deploy_keys: rule.push.keys
      .map((id) => keys.find((key) => key.id === id)?.title ?? `#${id}`)
      .sort(),
  };
}

/**
 * The risk of a new rule. Several rules can match one name, so beside a
 * wildcard a rule that lets through more than another may widen access.
 */
function creationRisk(after: Rule, rules: readonly Rule[]): Risk {
  const widens = rules.some(
    (rule) =>
      rule.name !== after.name &&
      (rule.name.includes('*') || after.name.includes('*')) &&
      riskOf(rule, after) === 'sensitive',
  );
  return after.force || widens ? 'sensitive' : 'normal';
}

/** Whether any side of a rule is declared as a list. */
const isListed = ({ push, merge }: BranchRule): boolean =>
  Array.isArray(push) || Array.isArray(merge);

/**
 * Whether a side the policy declares holds what cannot be compared nor sent
 * back: a member role, or users and groups where the policy gives one role.
 */
function declaresOther(declared: BranchRule, current: Rule): boolean {
  const push = declared.push !== undefined || declared.deploy_keys !== undefined;
  const alone = (side: Side, access: BranchRule['push']) =>
    typeof access === 'string' && hasPeople(side);
  return (
    (push && current.push.other) ||
    (declared.merge !== undefined && current.merge.other) ||
    alone(current.push, declared.push) ||
    alone(current.merge, declared.merge) ||
    (push && !isListed(declared) && hasPeople(current.push))
  );
}

/** Whether a rule holds what a change of it would lose. */
function unsendable(declared: BranchRule, current: Rule): boolean {
  const { push, merge } = current;
  const held = hasPeople(push) || hasPeople(merge);
  return (
    push.other || merge.other || (held && (!isListed(declared) || declaresOther(declared, current)))
  );
}

/** Whether a change lets more people or more things through. */
function riskOf(before: Rule, after: Rule): Risk {
  const loosens =
    widened(before.push, after.push) ||
    widened(before.merge, after.merge) ||
    (after.force && !before.force);
  return loosens ? 'sensitive' : 'normal';
}

/** The ids of the deploy keys with these titles, or why they cannot be used. */
function keyIds(
  titles: readonly string[],
  keys: readonly DeployKey[],
): { ids: number[] } | { problem: string } {
  const ids: number[] = [];
  for (const title of new Set(titles)) {
    const found = keys.filter((key) => key.title === title);
    const [key] = found;
    if (!key || found.length > 1) {
      const why = key ? 'several deploy keys have' : 'no deploy key has';
      return { problem: `In this project ${why} the title ${quote(title)}.` };
    }
    if (!key.canPush) {
      return { problem: `The deploy key ${quote(title)} has no write access to the project.` };
    }
    ids.push(key.id);
  }
  return { ids };
}

/**
 * The deploy keys a project will have once the policy was applied to them. A
 * key that does not exist yet has a negative id.
 */
function keysToBe(keys: readonly DeployKey[], declared: readonly DeployKeyRule[]) {
  const asked = new Map(declared.map((rule) => [fingerprintOf(rule.key) ?? '', rule]));
  const stay = keys.flatMap((key) => {
    const rule = asked.get(key.fingerprint);
    if (rule?.state === 'absent') return [];
    return [{ ...key, canPush: rule?.can_push ?? key.canPush }];
  });
  const added = [...asked]
    .filter(
      ([print, rule]) => rule.state !== 'absent' && !keys.some((k) => k.fingerprint === print),
    )
    .map(([print, rule], index) => ({
      id: -1 - index,
      title: rule.title ?? '',
      canPush: rule.can_push ?? false,
      fingerprint: print,
    }));
  return [...stay, ...added];
}

/** The changes of deploy keys that have to be made before a rule can name these. */
function keyChanges(
  path: string,
  ids: readonly number[],
  keys: readonly DeployKey[],
  after: readonly DeployKey[],
): string[] {
  return after
    .filter((key) => ids.includes(key.id))
    .filter((key) => !keys.some((held) => held.id === key.id && held.canPush))
    .map((key) => `${path}#${deployKeyOf(key.fingerprint)}`);
}

/** What the policy asks a rule to become, from what it is now. */
function wanted(
  declared: BranchRule,
  current: Rule | undefined,
  ids: readonly number[] | undefined,
  people: People,
): { after: Rule } | Refusal {
  const sides: Partial<Record<'push' | 'merge', Side>> = {};
  for (const part of ['push', 'merge'] as const) {
    const access = declared[part];
    if (access === undefined) continue;
    const found = sideFor(access, people);
    if ('code' in found) return found;
    sides[part] = found.side;
  }
  const push = sides.push ?? current?.push ?? rolesOnly([0]);
  return {
    after: {
      name: declared.name,
      push: { ...push, keys: ids ?? current?.push.keys ?? [] },
      merge: sides.merge ?? current?.merge ?? rolesOnly([0]),
      force: declared.allow_force_push ?? current?.force ?? false,
      inherited: false,
    },
  };
}

/** The access levels to send for one side, never an empty list. */
function levelsInput(side: Side): Record<string, unknown>[] {
  const roles = allowing(side.roles);
  const keys = side.keys.map((id) => ({ deployKeyId: `gid://gitlab/DeployKey/${id}` }));
  return [...(roles.length > 0 ? roles : [0]).map((accessLevel) => ({ accessLevel })), ...keys];
}

/**
 * One side of a new rule: the plain form for one role, which every tier takes,
 * and a list of entries for users, groups or several roles.
 */
function creationBody(part: 'push' | 'merge', side: Side): Record<string, unknown> {
  const roles = allowing(side.roles);
  if (hasPeople(side) || roles.length > 1) return { [`allowed_to_${part}`]: accessBody(side) };
  const keys = side.keys.map((id) => ({ deploy_key_id: id }));
  return {
    [`${part}_access_level`]: roles[0] ?? 0,
    ...(keys.length > 0 ? { [`allowed_to_${part}`]: keys } : {}),
  };
}

/** The id of each rule in GraphQL, by name. */
async function ruleIds(writer: Writer, path: string): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  let after: string | null = null;
  do {
    const data = (await writer.query(RULE_IDS, { path, after })) as {
      project?: {
        fullPath?: string;
        branchRules?: {
          nodes: { id: string; name: string }[];
          pageInfo: { hasNextPage: boolean; endCursor: string };
        };
      } | null;
    };
    const found = data?.project;
    /** An old path of a project that moved is not the project that was planned. */
    const moved = found?.fullPath?.toLowerCase() !== path.toLowerCase();
    const rules = moved ? undefined : found?.branchRules;
    for (const node of rules?.nodes ?? []) ids.set(node.name, node.id);
    after = rules?.pageInfo.hasNextPage ? rules.pageInfo.endCursor : null;
  } while (after);
  return ids;
}

/** Change one rule through GraphQL, sending its three parts complete. */
async function update(writer: Writer, id: string, rule: Rule): Promise<WriteFailure | undefined> {
  let errors: readonly unknown[] = [];
  const failure = await attempt(async () => {
    const data = (await writer.mutate(UPDATE, {
      input: {
        id,
        name: rule.name,
        branchProtection: {
          allowForcePush: rule.force,
          pushAccessLevels: levelsInput(rule.push),
          mergeAccessLevels: levelsInput(rule.merge),
        },
      },
    })) as { branchRuleUpdate?: { errors?: unknown[] } };
    errors = data?.branchRuleUpdate?.errors ?? [];
  });
  if (failure || errors.length === 0) return failure;
  const message = `GitLab refused the change: ${printable(errors.map(String).join('; '))}`;
  return { code: 'gitlab.invalid', message };
}

/** Create the adapter. */
export function protectedBranchesAdapter(): ResourceAdapter<BranchState, BranchWrite> {
  return {
    family: ruleFamily,

    async read(reader, { resource: project, policy }) {
      const declared = policy.protected_branches ?? [];
      if (declared.length === 0) return { rules: [], keys: [], people: NOBODY };
      const rules = await listRules(reader, project.id);
      const needsKeys = declared.some(
        (entry) =>
          entry.deploy_keys ||
          rules.some((rule) => rule.name === entry.name && rule.push.keys.length > 0),
      );
      const sides = rules
        .filter((rule) => declared.some((entry) => entry.name === rule.name))
        .flatMap((rule) => [rule.push, rule.merge]);
      const named = namedIn(declared.flatMap((entry) => [entry.push, entry.merge]));
      const people = await readPeople(reader, project.id, {
        ...named,
        shares: policy.shared_with?.entries.map((entry) => entry.name),
        userIds: sides.flatMap((side) => side.users),
        groupIds: sides.flatMap((side) => side.groups),
      });
      return { rules, keys: needsKeys ? await listKeys(reader, project.id) : [], people };
    },

    plan(target: Target, { rules, keys, people }, instance) {
      const planned: Planned<BranchWrite>[] = [];
      const blocked: Blocked[] = [];
      const future = keysToBe(keys, target.policy.deploy_keys ?? []);
      const named = [...keys, ...future.filter((key) => key.id < 0)];
      for (const declared of target.policy.protected_branches ?? []) {
        const { name } = declared;
        const key = `${ruleFamily}.${name}`;
        const current = rules.find((rule) => rule.name === name);
        const absent = declared.state === 'absent';
        if (absent && !current) continue;
        const stop = (code: Blocked['code'], reason: string) =>
          blocked.push(blockedOf(target, key, absent ? null : declared, code, reason));
        if (current?.inherited) {
          stop('conflict.inherited', 'A group protects this branch. Change it in the group.');
          continue;
        }
        if (absent && current) {
          if (unshown(current)) {
            stop(
              'conflict.access-levels',
              'The rule holds users, groups, roles or protections that the plan cannot show. Remove it by hand.',
            );
            continue;
          }
          const from = formOf(current, keys, people);
          const change = changeOf(target, key, 'delete', from, null, 'sensitive');
          const identity = [current, fingerprints(current, keys)];
          const pinned = pins('from', current, keys);
          planned.push({ change, data: { name }, removal: true, identity, pinned });
          continue;
        }
        const resolved = declared.deploy_keys && keyIds(declared.deploy_keys, future);
        if (resolved && 'problem' in resolved) {
          stop('unknown.deploy-key', resolved.problem);
          continue;
        }
        if (!current && (!declared.push || !declared.merge)) {
          stop('incomplete.rule', 'Protecting a new branch needs both "push" and "merge".');
          continue;
        }
        if (
          !current &&
          resolved?.ids.length &&
          instance.edition !== 'EE' &&
          mayBeOlderThan(instance.version, KEYS_AT_CREATION)
        ) {
          stop(
            'unavailable.setting',
            `GitLab Community Edition before ${KEYS_AT_CREATION} ignores the deploy keys of a rule it creates, and this may be one (version ${instance.version}). Protect the branch without "deploy_keys", apply, and then add them.`,
          );
          continue;
        }
        const listed = isListed(declared);
        const unpaid = instance.edition === 'CE' || isUnlicensed(instance);
        const unlicensed = unpaid ? premiumNeed([declared.push, declared.merge]) : undefined;
        if (unlicensed) {
          stop('unavailable.setting', unlicensed);
          continue;
        }
        const asked = wanted(declared, current, resolved?.ids, people);
        if ('code' in asked) {
          stop(asked.code, asked.reason);
          continue;
        }
        const { after } = asked;
        const unchanged = current !== undefined && same(current, after);
        if (unchanged && !declaresOther(declared, current)) continue;
        if (current && unsendable(declared, current)) {
          stop(
            'conflict.access-levels',
            'The rule allows users, groups or roles that Kitsuform cannot send back. Change it by hand, or remove them.',
          );
          continue;
        }
        const change = current
          ? changeOf(
              target,
              key,
              'update',
              formOf(current, keys, people),
              formOf(after, named, people),
              riskOf(current, after),
            )
          : changeOf(
              target,
              key,
              'create',
              null,
              formOf(after, named, people),
              creationRisk(after, rules),
            );
        const needs = keyChanges(target.resource.fullPath, resolved?.ids ?? [], keys, future);
        const pinned = [
          ...(current ? pins('from', current, keys) : []),
          ...pins('to', after, named),
        ];
        planned.push({
          change,
          data: {
            name,
            after,
            ...(listed ? { listed: current ? { before: current } : {} } : {}),
          },
          identity: pinned,
          pinned,
          ...(needs.length > 0 ? { needs } : {}),
        });
      }
      planned.sort((left, right) => Number(!!left.removal) - Number(!!right.removal));
      return { planned, blocked };
    },

    async apply({ writer, target }, planned) {
      const failures = new Map<string, WriteFailure>();
      const base = `/projects/${target.resource.id}/protected_branches`;
      let ids: Map<string, string> | WriteFailure | undefined;
      for (const { change, data } of planned) {
        const { name, after, listed } = data;
        let failure: WriteFailure | undefined;
        if (change.action === 'delete') {
          failure = await attempt(() => writer.delete(`${base}/${encodeURIComponent(name)}`));
        } else if (change.action === 'create' && after) {
          failure = await attempt(() =>
            writer.post(base, {
              name,
              allow_force_push: after.force,
              ...creationBody('push', after.push),
              ...creationBody('merge', after.merge),
            }),
          );
        } else if (after && listed?.before) {
          const { before } = listed;
          const push = accessChanges(before.push, after.push);
          const merge = accessChanges(before.merge, after.merge);
          failure = await attempt(() =>
            writer.patch(`${base}/${encodeURIComponent(name)}`, {
              allow_force_push: after.force,
              ...(push.length > 0 ? { allowed_to_push: push } : {}),
              ...(merge.length > 0 ? { allowed_to_merge: merge } : {}),
            }),
          );
        } else if (change.action === 'create' && after) {
          failure = await attempt(() =>
            writer.post(base, {
              name,
              push_access_level: allowing(after.push.roles)[0] ?? 0,
              merge_access_level: allowing(after.merge.roles)[0] ?? 0,
              allow_force_push: after.force,
              ...(after.push.keys.length === 0
                ? {}
                : { allowed_to_push: after.push.keys.map((id) => ({ deploy_key_id: id })) }),
            }),
          );
        } else if (after) {
          ids ??= await ruleIds(writer, target.resource.fullPath).catch((error: unknown) => {
            if (!(error instanceof GitLabError)) throw error;
            return {
              code: 'unavailable.graphql',
              message: `The rule cannot be changed without GraphQL. ${error.message}`,
              blocked: true,
            };
          });
          const id = ids instanceof Map ? ids.get(name) : undefined;
          if (!(ids instanceof Map)) failure = ids;
          else if (id) failure = await update(writer, id, after);
          else failure = { code: 'gitlab.not-found', message: 'GraphQL does not list the rule.' };
        }
        if (failure) failures.set(change.id, failure);
      }
      return failures;
    },

    async verify(reader, { resource: project }, planned) {
      const rules = await listRules(reader, project.id);
      const mismatches = new Map<string, string>();
      for (const { change, data } of planned) {
        const held = rules.find((rule) => rule.name === data.name);
        const asked = held && !held.push.other && !held.merge.other;
        if (data.after ? asked && same(held, data.after) : !held) continue;
        const form = held ? printable(JSON.stringify(formOf(held, [], NOBODY))) : 'no rule';
        mismatches.set(change.id, `GitLab holds ${form}.`);
      }
      return mismatches;
    },
  };
}
