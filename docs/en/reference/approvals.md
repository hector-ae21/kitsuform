---
title: Approval settings and rules
description: Every key of approvals and approval_rules, and who can be named in a rule.
nav: Approvals
---

*Available since 0.5.0.*

> [!WARNING]
> **GitLab Premium, not tried on Premium**
>
> These features need GitLab Premium. They were developed against the API
> reference of GitLab 19.7 and tried on GitLab EE 19.7 without a license and
> against a local stand-in for the Premium endpoints, not on Premium.

Both go in `defaults`, in a type or in a project entry.

## Settings

```yaml
approvals:
  reset_on_push: true
  author_approval: false
  committer_approval: false
  overrides_per_merge_request: false
```

Only the declared keys are compared and written. Approval settings always exist:
when GitLab returns none, the project is not compared (`gitlab.unreadable`). Any
setting that asks less is `sensitive`.

`reset_code_owners` needs `reset_on_push: false`. A policy that sets both to
`true` does not load. A group or the instance can lock an approval setting:
GitLab then answers success without changing it, and the change is `failed` with
`verify.mismatch`.

<!-- keys:approvals:start -->
| Key | GitLab attribute | Values | Meaning |
| --- | --- | --- | --- |
| `reset_on_push` | `reset_approvals_on_push` | `true`, `false` | A push removes the approvals. |
| `author_approval` | `merge_requests_author_approval` | `true`, `false` | Authors may approve. |
| `committer_approval` | `merge_requests_disable_committers_approval` | `true`, `false` | Committers may approve. |
| `overrides_per_merge_request` | `disable_overriding_approvers_per_merge_request` | `true`, `false` | Approvers can be changed in each merge request. |
| `require_reauthentication` | `require_reauthentication_to_approve` | `true`, `false` | Approving asks to sign in again. |
| `reset_code_owners` | `selective_code_owner_removals` | `true`, `false` | A push removes the approvals of the code owners of what changed. Needs reset_on_push off. |
<!-- keys:approvals:end -->

## Rules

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

<!-- keys:approval_rules:start -->
| Key | Values | Meaning |
| --- | --- | --- |
| `name` | text, at most 1024 characters | Name of the rule. |
| `required` | 0 to 100 | Approvals needed. |
| `users` | list of texts | Usernames of members who may approve. |
| `groups` | list of texts | Full paths of groups who may approve. |
| `branches` | `all protected`, or a list of branch names | Protected branches it applies to; an empty list is every branch. |
| `any` | `true`, `false` | The one rule any eligible user can fulfil; it takes no users or groups. |
| `state` | `present`, `absent` | `absent` removes it. Default `present`. |
<!-- keys:approval_rules:end -->

A rule is the one with this `name`. The list leaves alone the rules it does not
name, and a key left out keeps what GitLab has. `users` and `groups` replace
those of the rule.

- `any: true` is the one rule that any eligible user can fulfil. It is found by
  being that rule, whatever its name, and takes no users or groups. It is
  `conflict.rule-type` when a regular rule already has the name you give it.
- A regular rule that asks for approvals needs users or groups
  (`incomplete.rule`).
- `branches` is `all protected` or a list of protected branches. An empty list is
  every branch. A branch that the same policy protects is protected first.
- Every user must be a member of the project, directly or through a group, before
  the run. GitLab drops the others without saying so, so an unknown user is
  `unknown.user` and a user who is not a member is `conflict.not-member`. The same
  holds for the users a rule keeps because you left out `users`.
- Every group must be above the project or invited to it, else it is
  `conflict.not-member`. A share that the same run makes is only seen by the next
  one.
- The rules that GitLab keeps itself, for code owners and reports, are
  `conflict.rule-type`.
- A rule with groups that the token cannot see keeps them. A change of its
  `groups` and its removal are blocked (`conflict.hidden`).

Fewer approvals, fewer branches, more approvers and removals are `sensitive`. So
is a change that removes the last group, or that leaves no group and fewer users
than `required`.
