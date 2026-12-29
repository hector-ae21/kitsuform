---
title: Protected branches and tags
description: Keys of protected_branches and protected_tags, with roles, users and groups.
---

*Available since 0.2.0.*

`protected_branches` and `protected_tags` are lists, written in `defaults`, in a
type or in a project. A later layer replaces the whole list, and `null` removes
it. What the list does not name is left as it is; `state: absent` removes
something.

```yaml
defaults:
  protected_branches:
    - name: main
      push: no one
      merge: maintainers
      deploy_keys: [release]
    - name: old/*
      state: absent
  protected_tags:
    - name: v*
      create: maintainers
```

## Branches

A rule is matched by its name, wildcards included. A key you do not write keeps
what GitLab has. Protecting a new branch needs `push` and `merge`. `deploy_keys`
names, by title, keys of the project that have write access; `[]` removes them
all.

<!-- keys:protected_branches:start -->
| Key | Values | Meaning |
| --- | --- | --- |
| `name` | text | Name; `*` is a wildcard. |
| `push` | `no one`, `developers`, `maintainers`, `administrators`, or a list of `level`, `user` or `group` entries | Who may push. Needed to protect a new branch. |
| `merge` | `no one`, `developers`, `maintainers`, `administrators`, or a list of `level`, `user` or `group` entries | Who may merge. Needed to protect a new branch. |
| `allow_force_push` | `true`, `false` | Force push. A new protection defaults to `false`. |
| `deploy_keys` | list of texts | Titles of the deploy keys that may push. |
| `state` | `present`, `absent` | `absent` removes it. Default `present`. |
<!-- keys:protected_branches:end -->

Deploy keys on a branch rule that does not exist yet are blocked on Community
Edition, or an unknown edition, before 18.11. See
[compatibility](../releases/compatibility.md).

## Tags

`create` says who may create a tag that matches the name. With one level, a rule
that allows users, groups or several roles is not replaced.

<!-- keys:protected_tags:start -->
| Key | Values | Meaning |
| --- | --- | --- |
| `name` | text | Name; `*` is a wildcard. |
| `create` | `no one`, `developers`, `maintainers`, `administrators`, or a list of `level`, `user` or `group` entries | Who may create a matching tag. |
| `state` | `present`, `absent` | `absent` removes it. Default `present`. |
<!-- keys:protected_tags:end -->

## Users and groups

*Available since 0.5.0.* A list of users, groups or several roles needs GitLab
Premium. It was tried on GitLab EE 19.7 without a license and against a local
stand-in for the Premium endpoints, not on Premium.

```yaml
protected_branches:
  - name: main
    push: [{ group: my-company/release }]
    merge: [{ level: maintainers }, { user: ana }]
protected_tags:
  - { name: "v*", create: [{ user: ana }] }
```

`push`, `merge` and `create` take one level, as before, or a list of `level`, `user` and
`group` entries, compared as a set and written whole. Users need at least the Developer role,
and a group must be invited to the project itself, for example under `shared_with`. A group
above the project cannot be invited, so it cannot be named here.

- A rule that holds users or groups stays `conflict.access-levels` where the policy gives one
  level.
- Custom member roles are not managed, and a rule that holds one is not changed.
- A rule that holds users or groups is not removed: remove it by hand.
- On Community Edition, a list that names a user, a group or more than one role is blocked.
- GitLab EE without a license refuses a branch list that names a user or a group, and changes
  nothing.
- An entry that names nobody is only read as a role when GitLab describes it as that role, or
  not at all. Anything else, such as a group or a deploy key the token cannot see, is left alone
  and blocks what would replace or remove it.

How a rule is changed is in
[how changes are applied](apply-behavior.md#protected-branches).
