# Push rules, approvals and protected environments

These are features of GitLab Premium, declared for projects in `defaults`, `types` and
`projects`. They were developed against the API reference of GitLab 19.7 and have not been tried
on a Premium instance.

A family that GitLab refuses or does not have is blocked (`unavailable.setting`), one entry per
family and project, and the run ends with exit code 4. The other families go on. The reason tells
a missing tier from a role that may be too low when the instance says its plan. Use a token with
the `Maintainer` role.

The keys of every entry are in the [reference](configuration.md).

## Push rules and approval settings

```yaml
push_rules:
  prevent_secrets: true
  commit_message: "^[A-Z]+-[0-9]+ "
  max_file_size: 50
approvals:
  reset_on_push: true
  author_approval: false
  committer_approval: false
  overrides_per_merge_request: false
```

Only the keys that are declared are compared and written, key by key across the layers, and
`null` removes a value an earlier layer set. An empty text empties an expression. A project that
never had push rules gets them created.

Loosening is `sensitive`: turning a check off, emptying or changing an expression, a larger
`max_file_size` or `0`, which is no limit, and any approval setting that asks less.

`reset_code_owners` needs `reset_on_push: false`. A group or the instance can lock an approval
setting: GitLab then answers success without changing it, and the change is `failed` with
`verify.mismatch`.

## Approval rules

```yaml
approval_rules:
  - name: Security
    required: 2
    users: [ana]
    groups: [my-company/security]
    branches: [main]
  - name: Anyone
    any: true
    required: 1
```

A rule is the one with this `name`. The list leaves alone the rules it does not name, and a key
left out keeps what GitLab has. `users` and `groups` replace those of the rule.

- `any: true` is the one rule that any eligible user can fulfil. It is found by being that rule,
  whatever its name, and takes no users or groups.
- `branches` is `all protected` or a list of protected branches. An empty list is every branch.
  A branch that the same policy protects is protected first.
- Every user must be a member of the project, directly or through a group, before the run.
  GitLab drops the others without saying so, so an unknown user is `unknown.user` and a user who
  is not a member is `conflict.not-member`.
- The rules that GitLab keeps itself, for code owners and reports, are `conflict.rule-type`.
- A rule with groups that the token cannot see keeps them. A change of its `groups` and its
  removal are blocked (`conflict.hidden`).

Fewer approvals, fewer branches, more approvers and removals are `sensitive`.

## Protected environments

```yaml
protected_environments:
  - name: production
    deploy: [{ level: maintainers }, { user: ana }]
    approvals: [{ group: my-company/release, required: 1 }]
```

An entry of `deploy` and of `approvals` is one `level` (`developers`, `maintainers` or
`administrators`), one `user` or one `group`. Users need at least the Developer role, and GitLab
only takes groups the project is shared with. A new environment needs `deploy`.

The environment is changed in place, adding before removing, and is never unprotected to protect
it again. An entry that the policy cannot express, such as a group with inherited members, is
never dropped: if the lists would remove it, the change is `conflict.access-levels`.

More who may deploy, fewer approvals and removals are `sensitive`.

## Users and groups in protected branches and tags

```yaml
protected_branches:
  - name: main
    push: [{ group: my-company/release }]
    merge: [{ level: maintainers }, { user: ana }]
protected_tags:
  - { name: "v*", create: [{ user: ana }] }
```

`push`, `merge` and `create` take one level, as before, or a list of `level`, `user` and
`group` entries, compared as a set and written whole. Users need at least the Developer role.

- A rule that holds users or groups stays `conflict.access-levels` where the policy gives one
  level.
- Custom member roles are not managed, and a rule that holds one is not changed.
- A rule that holds users or groups is not removed: remove it by hand.
- On Community Edition, an entry that names a user or a group is blocked.
