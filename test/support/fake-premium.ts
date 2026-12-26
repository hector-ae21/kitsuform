/**
 * The endpoints of GitLab Premium on a project of the fake server, as the API
 * reference of GitLab 19.7 describes them. A project without a licence answers
 * as Community Edition does.
 */

import type { Contents } from './fake-groups.js';
import type { Forced, Received } from './fake-gitlab.js';
import { missing } from './fake-resources.js';
import type { Access, Resources } from './fake-resources.js';

type Body = Record<string, unknown>;

/** One approval rule as the fake holds it. */
export interface FakeRule {
  id: number;
  name: string;
  rule_type: string;
  approvals_required: number;
  users: { id: number; username: string }[];
  groups: { id: number; full_path: string }[];
  applies_to_all_protected_branches: boolean;
  protected_branches: { id: number; name: string }[];
  contains_hidden_groups: boolean;
}

/** One entry of a protected environment. */
export interface FakeEntry {
  id: number;
  access_level: number;
  user_id?: number | null;
  group_id?: number | null;
  group_inheritance_type?: number;
  required_approvals?: number;
}

export interface FakeEnvironment {
  name: string;
  deploy_access_levels: FakeEntry[];
  approval_rules: FakeEntry[];
}

/** What a project with GitLab Premium holds. */
export interface Premium {
  /** The body of `GET push_rule`, or `null` when never configured. */
  pushRule: Body | null;
  approvals: Body;
  rules: FakeRule[];
  environments: FakeEnvironment[];
}

export function premium(): Premium {
  return {
    pushRule: null,
    approvals: {
      reset_approvals_on_push: true,
      selective_code_owner_removals: false,
      disable_overriding_approvers_per_merge_request: false,
      merge_requests_author_approval: false,
      merge_requests_disable_committers_approval: false,
      require_reauthentication_to_approve: false,
    },
    rules: [],
    environments: [],
  };
}

const PUSH_DEFAULTS = {
  deny_delete_tag: false,
  member_check: false,
  prevent_secrets: false,
  commit_message_regex: null,
  commit_message_negative_regex: null,
  branch_name_regex: null,
  author_email_regex: null,
  file_name_regex: null,
  max_file_size: 0,
  commit_committer_check: null,
  commit_committer_name_check: false,
  reject_unsigned_commits: null,
  reject_non_dco_commits: null,
};

let ids = 5000;
const nextId = (): number => (ids += 1);

const refused = (status: number, message: string): Forced => ({ status, body: { message } });
const found = (body: unknown, status = 200): Forced => ({ status, body });

/** The members of a project, from itself and the groups above it. */
function isMember(contents: Contents, project: Body, user: number): boolean {
  const path = String(project['path_with_namespace']).toLowerCase();
  const above = contents.groups.filter((group) =>
    path.startsWith(`${String(group['full_path']).toLowerCase()}/`),
  );
  return [project, ...above].some((entry) =>
    (contents.members.get(entry['id']) ?? []).some((member) => member.id === user),
  );
}

function pushRule(held: Premium, method: string, sent: Body): Forced {
  if (method === 'GET') return found(held.pushRule ?? 'null');
  if (method === 'POST' && held.pushRule) return refused(422, 'Project push rule exists');
  if (method === 'PUT' && !held.pushRule) return missing();
  held.pushRule = { ...PUSH_DEFAULTS, id: 1, ...held.pushRule, ...sent };
  return found(held.pushRule, method === 'POST' ? 201 : 200);
}

function approvals(held: Premium, method: string, sent: Body): Forced {
  if (method === 'GET') return found(held.approvals);
  const next = { ...held.approvals, ...sent };
  if (next['selective_code_owner_removals'] && next['reset_approvals_on_push']) {
    return refused(400, 'selective_code_owner_removals requires reset_approvals_on_push off');
  }
  held.approvals = next;
  return found(next, 201);
}

/** A rule from what was sent: users who are not members are dropped in silence. */
function ruleOf(
  contents: Contents,
  project: Body,
  state: Resources,
  sent: Body,
  current: FakeRule | undefined,
): FakeRule {
  const userIds = (sent['user_ids'] ?? []) as number[];
  const groupIds = (sent['group_ids'] ?? []) as number[];
  const branchIds = sent['protected_branch_ids'] as number[] | undefined;
  return {
    id: current?.id ?? nextId(),
    name: String(sent['name'] ?? current?.name),
    rule_type: current?.rule_type ?? String(sent['rule_type'] ?? 'regular'),
    approvals_required: Number(sent['approvals_required'] ?? current?.approvals_required),
    users: contents.accounts
      .filter((account) => userIds.includes(account.id) && isMember(contents, project, account.id))
      .map(({ id, username }) => ({ id, username })),
    groups: contents.groups
      .filter((group) => groupIds.includes(Number(group['id'])))
      .map((group) => ({ id: Number(group['id']), full_path: String(group['full_path']) })),
    applies_to_all_protected_branches: sent['applies_to_all_protected_branches'] === true,
    protected_branches: (branchIds
      ? state.branches.filter((entry) => branchIds.includes(entry.rule))
      : []
    ).map((entry) => ({ id: entry.rule, name: entry.name })),
    contains_hidden_groups: current?.contains_hidden_groups ?? false,
  };
}

function approvalRules(
  contents: Contents,
  project: Body,
  state: Resources,
  held: Premium,
  { method, body }: Received,
  key: string | undefined,
): Forced | { list: unknown[] } {
  const sent = (body ?? {}) as Body;
  if (method === 'GET') return { list: held.rules };
  const at = held.rules.findIndex((rule) => String(rule.id) === key);
  if (method === 'POST') {
    const rule = ruleOf(contents, project, state, sent, undefined);
    if (
      rule.rule_type === 'any_approver' &&
      held.rules.some((r) => r.rule_type === rule.rule_type)
    ) {
      return refused(400, 'an any_approver rule already exists');
    }
    held.rules.push(rule);
    return found(rule, 201);
  }
  if (at < 0) return missing();
  if (method === 'DELETE') {
    held.rules.splice(at, 1);
    return { status: 204 };
  }
  held.rules[at] = ruleOf(contents, project, state, sent, held.rules[at]);
  return found(held.rules[at]);
}

/** Apply create, update and `_destroy` items, in their order. */
function entries(current: readonly FakeEntry[], items: readonly Body[]): FakeEntry[] {
  const held = [...current];
  for (const { id, _destroy, ...changes } of items) {
    const at = held.findIndex((entry) => entry.id === id);
    if (_destroy) held.splice(at, 1);
    else if (at >= 0) held[at] = { ...held[at]!, ...changes };
    else {
      held.push({
        id: nextId(),
        access_level: 40,
        user_id: null,
        group_id: null,
        group_inheritance_type: 0,
        ...changes,
      });
    }
  }
  return held;
}

function environments(
  held: Premium,
  { method, body }: Received,
  key: string | undefined,
): Forced | { list: unknown[] } {
  const sent = (body ?? {}) as Body;
  const name = key === undefined ? String(sent['name']) : decodeURIComponent(key);
  const at = held.environments.findIndex((environment) => environment.name === name);
  if (method === 'GET') return { list: held.environments };
  if (method === 'DELETE') {
    if (at < 0) return missing();
    held.environments.splice(at, 1);
    return { status: 204 };
  }
  if (method === 'POST' && at >= 0) return refused(409, 'Environment is already protected');
  if (method === 'PUT' && at < 0) return missing();
  const current = held.environments[at];
  const next = {
    name,
    deploy_access_levels: entries(
      current?.deploy_access_levels ?? [],
      (sent['deploy_access_levels'] ?? []) as Body[],
    ),
    approval_rules: entries(
      current?.approval_rules ?? [],
      (sent['approval_rules'] ?? []) as Body[],
    ),
  };
  if (current) held.environments[at] = next;
  else held.environments.push(next);
  return found(next, current ? 200 : 201);
}

const withIds = (list: Access[]): Access[] => {
  for (const entry of list) entry.id ??= nextId();
  return list;
};

/** Protected branches with users and groups, and changes of single entries. */
function branches(
  state: Resources,
  { method, body }: Received,
  key: string | undefined,
): Forced | { list: unknown[] } | undefined {
  const sent = (body ?? {}) as Body;
  if (method === 'GET') {
    for (const rule of state.branches) {
      withIds(rule.push_access_levels);
      withIds(rule.merge_access_levels);
    }
    return { list: state.branches.map((rule) => ({ ...rule, id: rule.rule })) };
  }
  if (method === 'POST') {
    const side = (part: 'push' | 'merge') => {
      const level = sent[`${part}_access_level`] as number | undefined;
      const plain = level === undefined ? [] : [{ access_level: level }];
      return withIds([...plain, ...((sent[`allowed_to_${part}`] ?? []) as Access[])]);
    };
    const rule = {
      rule: nextId(),
      name: String(sent['name']),
      allow_force_push: sent['allow_force_push'] === true,
      push_access_levels: side('push'),
      merge_access_levels: side('merge'),
    };
    state.branches.push(rule);
    return found(rule, 201);
  }
  if (method !== 'PATCH') return undefined;
  const rule = state.branches.find((entry) => entry.name === decodeURIComponent(key ?? ''));
  if (!rule) return missing();
  for (const side of ['push', 'merge'] as const) {
    let list = rule[`${side}_access_levels`];
    for (const item of (sent[`allowed_to_${side}`] ?? []) as (Access & { _destroy?: boolean })[]) {
      if (item._destroy) list = list.filter((entry) => entry.id !== item.id);
      else list = [...list, ...withIds([{ ...item }])];
    }
    rule[`${side}_access_levels`] = list;
  }
  rule.allow_force_push = sent['allow_force_push'] === true;
  return found(rule);
}

/** One request below `/projects/:id/`, or `undefined` when the plain fake answers it. */
export function premiumRoute(
  contents: Contents,
  project: Body,
  state: Resources,
  received: Received,
  family: string,
  key: string | undefined,
): Forced | { list: unknown[] } | undefined {
  const held = state.premium;
  if (!held) return undefined;
  const { method, body } = received;
  const sent = (body ?? {}) as Body;
  if (family === 'push_rule') return pushRule(held, method, sent);
  if (family === 'approvals') return approvals(held, method, sent);
  if (family === 'approval_rules') {
    return approvalRules(contents, project, state, held, received, key);
  }
  if (family === 'protected_environments') return environments(held, received, key);
  if (family === 'protected_branches') return branches(state, received, key);
  if (family === 'protected_tags' && method === 'POST' && sent['allowed_to_create']) {
    const tag = {
      name: String(sent['name']),
      create_access_levels: withIds([...(sent['allowed_to_create'] as Access[])]),
    };
    state.tags.push(tag);
    return found(tag, 201);
  }
  return undefined;
}
