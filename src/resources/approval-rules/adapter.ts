/**
 * The merge request approval rules of a project, a feature of GitLab Premium.
 * Only regular rules and the rule of any user are managed. GitLab replaces the
 * users and groups of a rule with those of each write, so both are sent whole.
 */

import { KitsuformError } from '../../errors.js';
import { record } from '../../gitlab/body.js';
import { printable, quote } from '../../report/format.js';
import type {
  ApprovalRule,
  Blocked,
  People,
  Person,
  Planned,
  Reader,
  Refusal,
  ResourceAdapter,
  Risk,
  Target,
  WriteFailure,
} from '../../types/index.js';
import { blockedOf, changeOf, pinsOf } from '../change.js';
import { NOBODY, groupIds, groupName, readPeople, userIds, userName } from '../people.js';
import { isUnlicensed, unlessUnoffered, unofferedReason } from '../premium.js';
import { listRules as listBranches } from '../protected-branches/adapter.js';
import { attempt } from '../write.js';

/** An approval rule as GitLab holds it, or as it should be. */
export interface HeldRule {
  /** `0` for a rule that does not exist yet. */
  readonly id: number;
  readonly name: string;
  readonly type: string;
  readonly required: number;
  readonly users: readonly number[];
  readonly groups: readonly number[];
  /** Whether it applies to all protected branches. */
  readonly allProtected: boolean;
  /** The protected branches it applies to; with none, every branch. */
  readonly branches: readonly string[];
  /** Whether it has groups that the token cannot see. */
  readonly hiddenGroups: boolean;
}

/** The approval rules of a project, with what is needed to compare them. */
export interface ApprovalState {
  /** Absent when GitLab does not offer them. */
  readonly rules?: readonly HeldRule[];
  readonly protectedNames: readonly string[];
  readonly people: People;
}

/** What a change of an approval rule needs. */
export interface ApprovalWrite {
  readonly id: number;
  /** Absent when the rule is removed. */
  readonly after?: HeldRule;
}

const family = 'approval_rules';
const ANY = 'any_approver';
const MANAGED = ['regular', ANY];

const personOf = (value: unknown, path: string, name: string): Person => {
  const body = record(value, path);
  return { id: Number(body['id']), name: String(body[name]) };
};

const listed = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** The approval rules of a project, with the names GitLab gives their approvers. */
export async function listApprovalRules(reader: Reader, id: number) {
  const path = `/projects/${id}/approval_rules`;
  const users: Person[] = [];
  const groups: Person[] = [];
  const rules = (await reader.getAll(path)).map((item): HeldRule => {
    const body = record(item, path);
    const own = listed(body['users']).map((user) => personOf(user, path, 'username'));
    const invited = listed(body['groups']).map((group) => personOf(group, path, 'full_path'));
    users.push(...own);
    groups.push(...invited);
    const hidden = body['contains_hidden_groups'];
    if (typeof hidden !== 'boolean') {
      const message = `GET ${path}: GitLab did not say whether a rule has hidden groups.`;
      throw new KitsuformError(message, 'gitlab.unreadable', 4);
    }
    return {
      id: Number(body['id']),
      name: String(body['name']),
      type: String(body['rule_type']),
      required: Number(body['approvals_required']),
      users: own.map((user) => user.id),
      groups: invited.map((group) => group.id),
      allProtected: body['applies_to_all_protected_branches'] === true,
      branches: listed(body['protected_branches']).map((branch) =>
        String(record(branch, path)['name']),
      ),
      hiddenGroups: hidden,
    };
  });
  return { rules, users, groups };
}

/** The branches of a rule in the words of the policy file. */
const branchesOf = ({ allProtected, branches }: HeldRule): 'all protected' | string[] =>
  allProtected ? 'all protected' : [...branches].sort((a, b) => a.localeCompare(b, 'en'));

/** A rule in the words of the policy file. */
export function formOfRule(rule: HeldRule, people: People) {
  const sorted = (names: string[]) => names.sort((a, b) => a.localeCompare(b, 'en'));
  return {
    name: rule.name,
    ...(rule.type === ANY
      ? { any: true }
      : {
          users: sorted(rule.users.map((id) => userName(people, id))),
          groups: sorted(rule.groups.map((id) => groupName(people, id))),
        }),
    required: rule.required,
    branches: branchesOf(rule),
  };
}

const sameSet = <T>(left: readonly T[], right: readonly T[]): boolean =>
  left.length === right.length && left.every((item) => right.includes(item));

const sameBranches = (left: HeldRule, right: HeldRule): boolean =>
  left.allProtected === right.allProtected &&
  (left.allProtected || sameSet(left.branches, right.branches));

const same = (left: HeldRule, right: HeldRule): boolean =>
  left.name === right.name &&
  left.type === right.type &&
  left.required === right.required &&
  sameSet(left.users, right.users) &&
  sameSet(left.groups, right.groups) &&
  sameBranches(left, right);

/** From the most branches to the fewest: every one, the protected ones, some of them. */
const rankOf = ({ allProtected, branches }: HeldRule): number =>
  allProtected ? 1 : branches.length === 0 ? 0 : 2;

/**
 * Whether a rule has no group left and too few users to give the approvals it
 * asks for.
 */
const shortOfApprovers = ({ type, required, users, groups, hiddenGroups }: HeldRule): boolean =>
  type !== ANY && !hiddenGroups && groups.length === 0 && users.length < required;

/**
 * Whether a change asks fewer approvals, of more people, on fewer branches, or
 * leaves too few who can approve.
 */
function riskOf(before: HeldRule | undefined, after: HeldRule): Risk {
  if (shortOfApprovers(after)) return 'sensitive';
  if (!before) return 'normal';
  const loosens =
    (before.groups.length > 0 && after.groups.length === 0) ||
    after.required < before.required ||
    after.users.some((id) => !before.users.includes(id)) ||
    after.groups.some((id) => !before.groups.includes(id)) ||
    rankOf(after) > rankOf(before) ||
    (rankOf(after) === 2 &&
      rankOf(before) === 2 &&
      before.branches.some((name) => !after.branches.includes(name)));
  return loosens ? 'sensitive' : 'normal';
}

const refusal = (code: Refusal['code'], reason: string): Refusal => ({ code, reason });

/** Why the rules GitLab holds under a declared entry cannot be changed. */
function heldRefusal(
  declared: ApprovalRule,
  found: readonly HeldRule[],
  rules: readonly HeldRule[],
): Refusal | undefined {
  const [current] = found;
  if (found.length > 1) {
    return refusal(
      'conflict.duplicate',
      'GitLab holds several rules with this name. Remove all but one by hand.',
    );
  }
  const taken = rules.some((rule) => rule.name === declared.name && rule.type !== ANY);
  if (declared.any === true && taken) {
    const reason = 'GitLab holds a regular rule with this name. Rename one of the two.';
    return refusal('conflict.rule-type', reason);
  }
  if (!current) return undefined;
  if (!MANAGED.includes(current.type)) {
    const reason = `GitLab keeps this rule itself (${printable(current.type)}), so Kitsuform does not change it.`;
    return refusal('conflict.rule-type', reason);
  }
  if (current.type === ANY && declared.any !== true && declared.state !== 'absent') {
    const reason = 'This is the rule of any eligible user. Declare it with "any: true".';
    return refusal('conflict.rule-type', reason);
  }
  return undefined;
}

/** The rules GitLab holds for a declared entry. */
function matching(declared: ApprovalRule, rules: readonly HeldRule[]): HeldRule[] {
  const named = rules.filter((rule) => rule.name === declared.name);
  if (declared.any !== true) return named;
  const any = rules.filter((rule) => rule.type === ANY);
  return any.length > 0 ? any : named;
}

/** What the policy asks a rule to become, from what it is now. */
function wanted(
  declared: ApprovalRule,
  current: HeldRule | undefined,
  people: People,
): { after: HeldRule } | Refusal {
  const any = declared.any === true;
  const users = declared.users && userIds(declared.users, people, 10);
  if (users && 'code' in users) return users;
  const groups = declared.groups && groupIds(declared.groups, people, true);
  if (groups && 'code' in groups) return groups;
  if (groups && current?.hiddenGroups && !sameSet(groups.ids, current.groups)) {
    const reason =
      'The rule has groups that the token cannot see, so its groups are not changed. Change them by hand.';
    return refusal('conflict.hidden', reason);
  }
  const required = declared.required ?? current?.required;
  if (required === undefined) {
    return refusal('incomplete.rule', 'A new approval rule needs "required".');
  }
  const branches = Array.isArray(declared.branches)
    ? [...new Set(declared.branches)]
    : declared.branches;
  const all = branches === 'all protected';
  return {
    after: {
      id: current?.id ?? 0,
      name: declared.name,
      type: any ? ANY : 'regular',
      required,
      users: users?.ids ?? current?.users ?? [],
      groups: groups?.ids ?? current?.groups ?? [],
      allProtected: branches === undefined ? (current?.allProtected ?? false) : all,
      branches: branches === undefined ? (current?.branches ?? []) : all ? [] : branches,
      hiddenGroups: current?.hiddenGroups ?? false,
    },
  };
}

/**
 * Why a rule cannot be written as asked: users it keeps without being declared
 * are dropped by GitLab when they are not members, and a regular rule that asks
 * for approvals needs someone to give them.
 */
function approverRefusal(
  declared: ApprovalRule,
  after: HeldRule,
  people: People,
): Refusal | undefined {
  const kept = declared.users === undefined && after.type !== ANY ? after.users : [];
  const stranger = kept.find((id) => (people.members.get(id) ?? 0) < 10);
  if (stranger !== undefined) {
    const reason = `${quote(userName(people, stranger))} is not a member of the project, so GitLab would drop them from the rule. Declare "users", or add them first.`;
    return refusal('conflict.not-member', reason);
  }
  const nobody = after.users.length === 0 && shortOfApprovers(after);
  if (nobody && after.required > 0) {
    const reason = 'A rule that asks for approvals needs "users" or "groups".';
    return refusal('incomplete.rule', reason);
  }
  return undefined;
}

/** The branches a rule names that the same run protects, or why it cannot name them. */
function branchNeeds(
  target: Target,
  names: readonly string[],
  protectedNames: readonly string[],
): { needs: string[] } | Refusal {
  const needs: string[] = [];
  for (const name of names) {
    const declared = target.policy.protected_branches?.find((rule) => rule.name === name);
    const removed = declared?.state === 'absent';
    if (protectedNames.includes(name) && !removed) continue;
    if (!declared || removed) {
      const reason = removed
        ? `The branch ${quote(name)} is one whose protection the policy removes.`
        : `The branch ${quote(name)} is not protected, and the policy does not protect it.`;
      return refusal('unknown.branch', reason);
    }
    needs.push(`${target.resource.fullPath}#protected_branches.${name}`);
  }
  return { needs };
}

/** What GitLab takes for a rule. */
function bodyOf(rule: HeldRule, branchIds: readonly number[]): Record<string, unknown> {
  return {
    name: rule.name,
    approvals_required: rule.required,
    ...(rule.type === ANY ? {} : { user_ids: rule.users, group_ids: rule.groups }),
    applies_to_all_protected_branches: rule.allProtected,
    protected_branch_ids: branchIds,
  };
}

async function branchIdsOf(reader: Reader, id: number): Promise<Map<string, number>> {
  const path = `/projects/${id}/protected_branches`;
  return new Map(
    (await reader.getAll(path)).map((item) => {
      const body = record(item, path);
      return [String(body['name']), Number(body['id'])];
    }),
  );
}

/** Create the adapter. */
export function approvalRulesAdapter(): ResourceAdapter<ApprovalState, ApprovalWrite> {
  return {
    family,

    async read(reader, { resource: project, policy }) {
      const declared = policy.approval_rules ?? [];
      const nothing = { rules: [], protectedNames: [], people: NOBODY };
      if (declared.length === 0) return nothing;
      const held = await unlessUnoffered(() => listApprovalRules(reader, project.id));
      if (!held) return { protectedNames: [], people: NOBODY };
      /** Users a write would send back because the policy does not declare them. */
      const kept = declared
        .filter((entry) => entry.users === undefined && entry.state !== 'absent')
        .flatMap((entry) => matching(entry, held.rules).flatMap((rule) => rule.users));
      const people = await readPeople(reader, project.id, {
        users: declared.flatMap((rule) => rule.users ?? []),
        groups: declared.flatMap((rule) => rule.groups ?? []),
        memberIds: kept,
        shares: policy.shared_with?.entries.map((entry) => entry.name),
        known: { users: held.users, groups: held.groups },
      });
      const names = declared.some((rule) => Array.isArray(rule.branches));
      const branches = names ? await listBranches(reader, project.id) : [];
      return { rules: held.rules, protectedNames: branches.map((rule) => rule.name), people };
    },

    plan(target: Target, { rules, protectedNames, people }, instance) {
      const planned: Planned<ApprovalWrite>[] = [];
      const blocked: Blocked[] = [];
      const entries = target.policy.approval_rules ?? [];
      if (!rules || (entries.length > 0 && isUnlicensed(instance))) {
        const reason = unofferedReason('approval rules', instance);
        const to = entries.map((rule) => rule.name);
        blocked.push(blockedOf(target, family, to, 'unavailable.setting', reason));
        return { planned, blocked };
      }
      for (const declared of entries) {
        const key = `${family}.${declared.name}`;
        const absent = declared.state === 'absent';
        const stop = ({ code, reason }: Refusal) =>
          blocked.push(blockedOf(target, key, absent ? null : declared, code, reason));
        const found = matching(declared, rules);
        const [current] = found;
        if (absent && !current) continue;
        const refused = heldRefusal(declared, found, rules);
        if (refused) {
          stop(refused);
          continue;
        }
        if (absent && current) {
          if (current.hiddenGroups) {
            const reason = 'The rule has groups that the plan cannot show. Remove it by hand.';
            stop(refusal('conflict.hidden', reason));
            continue;
          }
          const from = formOfRule(current, people);
          planned.push({
            change: {
              ...changeOf(target, key, 'delete', from, null, 'sensitive'),
              subjectId: current.id,
            },
            data: { id: current.id },
            removal: true,
            identity: current,
            pinned: pinsOf('from', current),
          });
          continue;
        }
        const asked = wanted(declared, current, people);
        if ('code' in asked) {
          stop(asked);
          continue;
        }
        const { after } = asked;
        if (current && same(current, after)) continue;
        const short = approverRefusal(declared, after, people);
        if (short) {
          stop(short);
          continue;
        }
        const branches = Array.isArray(declared.branches) ? after.branches : [];
        const needed = branchNeeds(target, branches, protectedNames);
        if ('code' in needed) {
          stop(needed);
          continue;
        }
        const to = formOfRule(after, people);
        const change = current
          ? {
              ...changeOf(
                target,
                key,
                'update',
                formOfRule(current, people),
                to,
                riskOf(current, after),
              ),
              subjectId: current.id,
            }
          : changeOf(target, key, 'create', null, to, riskOf(undefined, after));
        planned.push({
          change,
          data: { id: after.id, after },
          identity: [current ?? null, after.users, after.groups],
          pinned: [...(current ? pinsOf('from', current) : []), ...pinsOf('to', after)],
          ...(needed.needs.length > 0 ? { needs: needed.needs } : {}),
        });
      }
      planned.sort((left, right) => Number(!!left.removal) - Number(!!right.removal));
      return { planned, blocked };
    },

    async apply({ reader, writer, target }, planned) {
      const failures = new Map<string, WriteFailure>();
      const base = `/projects/${target.resource.id}/approval_rules`;
      let ids: Map<string, number> | undefined;
      for (const { change, data } of planned) {
        const { id, after } = data;
        if (!after) {
          const failure = await attempt(() => writer.delete(`${base}/${id}`));
          if (failure) failures.set(change.id, failure);
          continue;
        }
        if (after.branches.length > 0) ids ??= await branchIdsOf(reader, target.resource.id);
        const missing = after.branches.find((name) => !ids?.has(name));
        if (missing !== undefined) {
          const message = `The branch ${quote(missing)} is not protected.`;
          failures.set(change.id, { code: 'unknown.branch', message, blocked: true });
          continue;
        }
        const body = bodyOf(
          after,
          after.branches.map((name) => ids?.get(name) ?? 0),
        );
        const failure = await attempt(() =>
          change.action === 'create'
            ? writer.post(base, { ...body, ...(after.type === ANY ? { rule_type: ANY } : {}) })
            : writer.put(`${base}/${id}`, body),
        );
        if (failure) failures.set(change.id, failure);
      }
      return failures;
    },

    async verify(reader, { resource: project }, planned) {
      const { rules, users, groups } = await listApprovalRules(reader, project.id);
      const people = {
        ...NOBODY,
        userNames: new Map(users.map(({ id, name }) => [id, name])),
        groupNames: new Map(groups.map(({ id, name }) => [id, name])),
      };
      const mismatches = new Map<string, string>();
      for (const { change, data } of planned) {
        const { id, after } = data;
        const held = rules.find((rule) => (id ? rule.id === id : rule.name === after?.name));
        if (after ? held && same(held, after) : !held) continue;
        const form = held ? printable(JSON.stringify(formOfRule(held, people))) : 'no rule';
        mismatches.set(change.id, `GitLab holds ${form}.`);
      }
      return mismatches;
    },
  };
}
