---
title: Protected environments
description: Every key of protected_environments and how an environment is changed in place.
---

*Available since 0.5.0.*

> [!WARNING]
> **GitLab Premium, not tried on Premium**
>
> These features need GitLab Premium. They were developed against the API
> reference of GitLab 19.7 and tried on GitLab EE 19.7 without a license and
> against a local stand-in for the Premium endpoints, not on Premium.

`protected_environments` is a list for projects, in `defaults`, in a type or
in a project entry.

```yaml
protected_environments:
  - name: production
    deploy: [{ level: maintainers }, { user: ana }]
    approvals: [{ group: my-company/release, required: 1 }]
```

## Keys

<!-- keys:protected_environments:start -->
| Key | Values | Meaning |
| --- | --- | --- |
| `name` | text, at most 255 characters | Name of the environment. |
| `deploy` | list of `level`, `user` or `group` entries | Who may deploy. Needed to protect a new environment. |
| `approvals` | list of `level`, `user` or `group` entries, each with `required` | Who approves a deployment, and how many approvals of each. |
| `state` | `present`, `absent` | `absent` removes it. Default `present`. |
<!-- keys:protected_environments:end -->

## Behavior

An entry of `deploy` and of `approvals` is one `level` (`developers`, `maintainers` or
`administrators`), one `user` or one `group`. Users need at least the Developer role, and a
group must be invited to the project itself, for example under `shared_with`; a group above the
project, or one invited to such a group, does not count. A new environment needs `deploy`.

The environment is changed in place, adding before removing, and is never unprotected to protect
it again. An entry that the policy cannot express, such as a group with inherited members, is
never dropped: if the lists would remove it, the change is `conflict.access-levels`. When you
declare a group that GitLab holds with its inherited members, it is kept as it is and the run says
so.

More who may deploy, fewer approvals and removals are `sensitive`.
