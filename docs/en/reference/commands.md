---
title: Commands
description: Every Kitsuform command and option, and what a plan and an apply report.
---

Only `apply` changes anything in GitLab.

| Command | What it does | Available since |
| --- | --- | --- |
| `kitsuform plan` | Shows what differs from the policy. | 0.1.0 |
| `kitsuform apply` | Plans, asks, changes GitLab and reads it back. | 0.2.0 |
| `kitsuform audit` | Reports projects that miss the `audit` rules of their group. | 0.1.0 |
| `kitsuform config validate` | Checks the policy. Needs no token and contacts nothing. | 0.1.0 |
| `kitsuform inspect config` | Shows what applies to one group or project. Contacts nothing. | 0.3.0 |
| `kitsuform init` | Writes a policy from what a group has now. | 0.3.0 |
| `kitsuform inspect instance` | Shows the version and edition of GitLab and the facts of the token. | 0.1.0 |

`--help` (`-h`) and `--version` (`-v`) work everywhere. *Since 1.3.0*, without any argument,
`kitsuform` prints the same help as `--help` and exits 0. An option that a command does not use is
an error.

## Options

| Option | Commands | Meaning |
| --- | --- | --- |
| `--config <file>` | `plan`, `apply`, `audit`, `config validate`, `inspect config` | Policy file. Default `kitsuform.yml`. |
| `--host <url>` | `plan`, `apply`, `audit`, `inspect instance`, `init` | Instance address. |
| `--group <path>` | `plan`, `apply`, `audit` | Only this declared group. May be repeated. |
| `--group <path>` | `inspect config`, `init` | The group, by full path. Given once. |
| `--project <path>` | `plan`, `apply`, `audit` | Only this project, by path below its group or full path. No group is compared. |
| `--project <path>` | `inspect config` | The project, by full path. |
| `--type <name>` | `plan`, `apply`, `audit` | Only the projects declared with this type. No group is compared. |
| `--concurrency <n>` | `plan`, `apply`, `audit`, `init` | Requests at once, 1 to 16. Default 4. |
| `--format text\|json` | all but `init` | Output format. Default `text`. |
| `--out <file>` | `plan` | Save the plan to a file. Since 0.2.0. |
| `--out <file>` | `init` | Write the policy to a file that does not exist yet. |
| `--expires-in <minutes>` | `plan` | With `--out`: how many minutes it is valid, 1 to 10080. Default 60. Since 0.2.0. |
| `--plan <file>` | `apply` | Apply a saved plan. Not with `--group`, `--project`, `--type` or `--rotate-secrets`. |
| `--rotate-secrets` | `plan`, `apply` | Also write hidden variables and webhook tokens, which cannot be compared. Since 0.4.0. |
| `--allow-missing-values` | `plan` | Do not compare values whose environment variable is absent. A webhook whose `url_from` variable is absent is left out of the plan. Not with `--out`. Since 0.4.0. |
| `--yes` | `apply` | Do not ask. |
| `--allow-destructive` | `apply` | Also apply destructive changes. |

The token is read from `KITSUFORM_TOKEN`, or else `GITLAB_TOKEN`. A warning is
written to standard error when it expires within 14 days.

For an instance with its own certificate authority, set `NODE_EXTRA_CA_CERTS` to
the path of its PEM file.

The address comes from `--host`, `KITSUFORM_HOST`, `CI_SERVER_URL` or
`https://gitlab.com`, in that order.

## inspect config

*Available since 0.3.0.*

```bash
kitsuform inspect config --project my-company/platform/api
kitsuform inspect config --group my-company/platform
```

Shows each managed key of one project, or of a declared group or subgroup, with
its value, the layer that wins (`defaults`, `types.<name>`, `projects.<path>`,
`group` or `subgroups.<path>`) and the file and line. The type of a project is the
one the policy gives it, so GitLab is not contacted and no token is needed. Lists
are shown whole; members and shares, one by one.

## init

*Available since 0.3.0.*

```bash
kitsuform init --group my-company --out kitsuform.yml
```

Reads the group, its subgroups and its projects, and writes a policy whose plan is
empty. See [adopt an existing group](../guides/adopt-a-group.md) for what it
writes and what it leaves out.

## What a plan says

- **Change**: something to create, update or delete. Changes that widen
  visibility, touch forks, access requests or public jobs, stop requiring a
  successful pipeline or resolved threads, let more people or keys push, merge or
  create tags, or remove a protection are marked `sensitive`. So are a new branch
  protection that allows force push, and a new branch or tag rule that lets through
  more than an existing one that may match the same names, when either has a
  wildcard. Deleting a label is `destructive`: GitLab also removes it from issues
  and merge requests, and does not keep it. So is a change of an existing share,
  which removes it first. So is `ci.keep_latest_artifact: false`: the latest
  artifacts then expire like the others and GitLab deletes them. So are removing a
  variable, a webhook or a deploy key, and writing over the value of a variable or
  the token of a webhook.
- **Blocked**: a difference that cannot be applied. See [codes](codes.md). Since
  0.5.0, `conflict.rule-type`, `conflict.not-member` and `unknown.branch` come from
  approvals and environments. A user GitLab does not know is `unknown.user`, and a
  group the token cannot see is `unknown.group`.
- **Not read**: a project that could not be read.
- **Skipped**: a project that is archived, marked for deletion or has
  `manage: false`.
- **Excluded**: projects left out by `exclude`. Only their number is shown.

## What apply says

*Available since 0.2.0.*

Every change ends in one outcome: `applied`, `failed` or `blocked`, with a `code`
and a `reason` for the last two. See
[how changes are applied](apply-behavior.md).
