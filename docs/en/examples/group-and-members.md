---
title: Group and members
description: Group settings, direct members, sharing and a subgroup.
---

*Available since 0.3.0.* It needs a token with the `Owner` role.

## Configuration

```yaml title="kitsuform.yml" file="_examples/group-and-members/kitsuform.yml"
version: 1
groups:
  example-group:
    settings:
      visibility: private
      request_access: false
      project_creation: maintainer
      subgroup_creation: owner
      two_factor:
        required: true
        grace_period: 48
      default_branch_protection:
        push: no one
        merge: maintainers
        allow_force_push: false
    members:
      alex: owner
      sam: { level: developer, expires: 2030-12-31 }
    members_mode: additive
    shared_with:
      example-security/reviewers: reporter
    subgroups:
      platform:
        settings:
          description: Shared services
        members:
          robin: maintainer
    defaults:
      members:
        ci-reader: reporter
```

## Before you apply

- The members, the shared group and the subgroup must exist.
- `members_mode: additive` leaves members you do not name. `exact` would remove
  their direct access.
- Add the user of the token to the owners if you switch to `exact`.
