---
title: Policy file
description: The structure of the Kitsuform policy, which value wins, imports, host and the keys of the file, group, audit and project entry.
---

Kitsuform reads `kitsuform.yml`, or the file given with `--config`. It is one YAML
1.2 document of at most 1 MB.

```yaml title="kitsuform.yml"
version: 1
host: https://gitlab.com
imports: [presets/base.yml]
groups:
  my-company:
    audit:
      require_description: true
      require_topics: true
      require_type: true
      max_topics: 8
    exclude: [sandbox/*, legacy/old-api]
    defaults:
      general:
        visibility: private
      merge:
        squash: default_on
    types:
      service:
        merge:
          pipelines_must_succeed: true
    projects:
      platform/api:
        type: service
        merge:
          squash: null
      platform/experiment:
        manage: false
```

## Groups and projects

A group is named by its full path, such as `my-company` or `my-company/platform`.
It includes the projects of all its subgroups. Projects that are only shared with
the group are not included. Two declared groups cannot contain one another.

Projects, in `projects` and `exclude`, are named by their path below the group.
Paths are compared without regard to case. A project declared in `projects` that
the group does not have is an error.

## Which value wins

For each setting: `defaults`, then the type of the project, then the project
entry. The last one that writes the key wins. Lists are replaced, not joined.

`null` removes a value set by an earlier layer, so Kitsuform does not manage that
setting for that project. To empty a text, such as a commit template, write `""`.

`members` and `shared_with` are the exception to the lists: the maps of the layers
are merged name by name, without regard to case, and `null` as a value removes a
name.

A setting that no layer writes is not managed: Kitsuform does not look at it.

## Imports

`imports` lists files that are merged before the file that names them, first to
last. Paths are relative to that file and must stay inside the directory of the
entry file. Cycles are errors. Every file needs `version: 1`.

Mappings are merged key by key. Any other value, a list included, is replaced.

## The host

`host` says which instance the policy is for. It never decides where the token is
sent: the address comes from `--host`, `KITSUFORM_HOST`, `CI_SERVER_URL` or
`https://gitlab.com`, in that order. When `host` names another instance, the run
stops before any request.

The address must use `https`. `http` is accepted only for `localhost`, `127.0.0.1`
and `[::1]`.

## Errors

Unknown keys, wrong values, duplicate keys, undefined types and anything that
looks like a GitLab token are errors. All problems are listed at once, with file
and line.

## Editor support

[`schema/config.schema.json`](https://github.com/hector-ae21/kitsuform/blob/v1.3.0/schema/config.schema.json)
describes the file. Editors that use the YAML language server can read it from a
first line such as:

```yaml
# yaml-language-server: $schema=./node_modules/@hector21/kitsuform/schema/config.schema.json
```

## Keys

### Top of the file

<!-- keys:file:start -->
| Key | Values | Meaning |
| --- | --- | --- |
| `version` | `1` | Version of the format. Required in every file. |
| `host` | text | The instance this policy is for. It is checked, never used as the address. |
| `imports` | list of texts | Files merged before this one, relative to this file. |
| `groups` | mapping | Groups, by full path. Subgroups are included. |
<!-- keys:file:end -->

### Group

<!-- keys:group:start -->
| Key | Values | Meaning | Since |
| --- | --- | --- | --- |
| `audit` | mapping | Checks that `audit` runs. | 0.1.0 |
| `exclude` | list of texts | Project paths below the group to leave out. `*` matches within a segment, `**` across. | 0.1.0 |
| `defaults` | mapping | Settings of every project of the group. | 0.1.0 |
| `types` | mapping | Named sets of settings. | 0.1.0 |
| `projects` | mapping | Single projects, by path below the group. | 0.1.0 |
| `settings` | mapping | The group itself. See [group settings](group-settings.md). | 0.3.0 |
| `members` | mapping | Direct members, by username. | 0.3.0 |
| `members_mode` | `additive`, `exact` | `exact` also removes direct access that is not listed. Default `additive`. | 0.3.0 |
| `shared_with` | mapping | Groups it is shared with, by full path. | 0.3.0 |
| `shared_with_mode` | `additive`, `exact` | `exact` also removes direct access that is not listed. Default `additive`. | 0.3.0 |
| `subgroups` | mapping | Subgroups, by path below the group. | 0.3.0 |
| `variables` | list of entries | [CI/CD variables](variables.md). | 0.4.0 |
| `webhooks` | list of entries | [Webhooks](webhooks.md). | 0.4.0 |
<!-- keys:group:end -->

`defaults`, `types` and `projects` hold the settings of projects:
[`general`, `features`, `merge`, `ci`](project-settings.md),
[`protected_branches`, `protected_tags`](protected-branches-and-tags.md),
[`labels`](labels.md), [`members`, `shared_with`](members-and-sharing.md),
[`variables`](variables.md), [`webhooks`](webhooks.md) and
[`deploy_keys`](deploy-keys.md). Since 0.5.0 also
[`push_rules`](push-rules.md), [`approvals`, `approval_rules`](approvals.md) and
[`protected_environments`](protected-environments.md).

### audit

<!-- keys:audit:start -->
| Key | Values | Meaning |
| --- | --- | --- |
| `require_description` | `true`, `false` | Report projects without a description. |
| `require_topics` | `true`, `false` | Report projects without topics. |
| `require_type` | `true`, `false` | Report projects that the file gives no type. |
| `max_topics` | 0 to 1000 | Report projects with more topics than this. |
<!-- keys:audit:end -->

### Project entry, besides the settings

<!-- keys:project:start -->
| Key | Values | Meaning |
| --- | --- | --- |
| `type` | text | Name of one of the types of the group. |
| `manage` | `true`, `false` | `false` leaves the project alone. Default `true`. |
<!-- keys:project:end -->
