---
title: Groups and members
description: Declare the settings, direct members and shares of a group and its subgroups.
---

*Available since 0.3.0.*

A declared group can say what the group itself, and any subgroup, should be: its
settings, its direct members and the groups it is shared with. Projects take
members and shares from `defaults`, their type and their entry.

```yaml title="kitsuform.yml"
version: 1
groups:
  my-company:
    settings:
      visibility: private
      two_factor:
        required: true
      default_branch_protection:
        push: no one
        merge: maintainers
    members:
      ana: owner
      luis: { level: developer, expires: 2030-03-01 }
    shared_with:
      security/reviewers: reporter
    subgroups:
      platform:
        members:
          marta: maintainer
    defaults:
      members:
        ci-reader: reporter
```

A subgroup is named by its path below the group, such as `platform` or
`platform/tools`. A declared subgroup that does not exist is an error. What you do
not declare is not managed.

## Use an Owner token

Changing the settings, members or shares of a group needs the `Owner` role.

## Choose a members mode

- `additive`, the default, leaves members you do not name.
- `exact` removes their direct access. It applies only where a `members` map is
  written.

Removals are `destructive`. The full rules are in
[members and sharing](../reference/members-and-sharing.md), and every key of
`settings` is in [group settings](../reference/group-settings.md).

`--project` and `--type` are about projects only: with either of them, no group or
subgroup is compared or changed.
