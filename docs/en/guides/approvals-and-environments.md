---
title: Approvals and environments
description: Declare push rules, approvals and protected environments of GitLab Premium, and read what GitLab refuses.
---

*Available since 0.5.0.*

> [!WARNING]
> **GitLab Premium, not tried on Premium**
>
> These features need GitLab Premium. They were developed against the API
> reference of GitLab 19.7 and tried on GitLab EE 19.7 without a license and
> against a local stand-in for the Premium endpoints, not on Premium.

They are declared for projects in `defaults`, `types` and `projects`. Use a
token with the `Maintainer` role.

```yaml title="kitsuform.yml"
version: 1
groups:
  my-company:
    defaults:
      push_rules:
        prevent_secrets: true
        max_file_size: 50
      approvals:
        reset_on_push: true
        author_approval: false
      approval_rules:
        - name: Anyone
          any: true
          required: 1
```

## Start with a plan

```console
kitsuform plan
```

A family that GitLab refuses or does not have is blocked
(`unavailable.setting`), one entry per family and project, and the run ends with
exit code 4. The other families go on. The reason tells a missing tier from a role
that may be too low when the instance says its plan. An instance that says it has
no license (plan `free`, from GitLab 19.6) blocks them before writing.

## Read what loosens

Turning a check off, fewer approvals, fewer branches, more approvers, more who may
deploy and removals are marked `sensitive`.

## The keys

- [Push rules](../reference/push-rules.md)
- [Approval settings and rules](../reference/approvals.md)
- [Protected environments](../reference/protected-environments.md)
- [Users and groups in protected branches and tags](../reference/protected-branches-and-tags.md#users-and-groups)

A complete policy is in [the example](../examples/approvals.md).
