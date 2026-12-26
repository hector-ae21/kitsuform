# Commands

Only `apply` changes anything in GitLab.

| Command | What it does |
| --- | --- |
| `kitsuform plan` | Shows what differs from the policy. |
| `kitsuform apply` | Plans, asks, changes GitLab and reads it back. |
| `kitsuform audit` | Reports projects that miss the `audit` rules of their group. |
| `kitsuform config validate` | Checks the policy. Needs no token and contacts nothing. |
| `kitsuform inspect config` | Shows what applies to one group or project. Contacts nothing. |
| `kitsuform init` | Writes a policy from what a group has now. |
| `kitsuform inspect instance` | Shows the version and edition of GitLab and the facts of the token. |

`--help` and `--version` work everywhere. An option that a command does not use is an error.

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
| `--out <file>` | `plan` | Save the plan to a file. |
| `--out <file>` | `init` | Write the policy to a file that does not exist yet. |
| `--expires-in <minutes>` | `plan` | With `--out`: how long it is valid, 1 to 10080. Default 60. |
| `--plan <file>` | `apply` | Apply a saved plan. Not with `--group`, `--project`, `--type` or `--rotate-secrets`. |
| `--rotate-secrets` | `plan`, `apply` | Also write hidden variables and webhook tokens, which cannot be compared. |
| `--allow-missing-values` | `plan` | Do not compare values whose environment variable is absent. Not with `--out`. |
| `--yes` | `apply` | Do not ask. |
| `--allow-destructive` | `apply` | Also apply destructive changes. |

The token is read from `KITSUFORM_TOKEN`, or else `GITLAB_TOKEN`. A warning is written to
standard error when it expires within 14 days.

## inspect config

```bash
kitsuform inspect config --project my-company/platform/api
kitsuform inspect config --group my-company/platform
```

Shows each managed key of one project, or of a declared group or subgroup, with its value, the
layer that wins (`defaults`, `types.<name>`, `projects.<path>`, `group` or
`subgroups.<path>`) and the file and line. The type of a project is the one the policy gives it,
so GitLab is not contacted and no token is needed. Lists are shown whole; members and shares, one
by one.

## init

```bash
kitsuform init --group my-company --out kitsuform.yml
```

Reads the group, its subgroups and its projects, and writes a policy whose plan is empty. A value
that at least two projects share, and more than half of them hold, goes to `defaults`; the rest
goes to each project, with `null` where a project has no value for a default. Settings of the
group and of its subgroups are written, and protected branches, protected tags and labels when
the file can express them.

Members, shared groups, CI/CD variables, webhooks, deploy keys and anything else that may hold a
secret are never written. Left out too are texts and names that look like a secret: a GitLab token or
session cookie, the token in use, a URL with a user part, and a URL with a credential in its
query. A name that does is not repeated anywhere. A project with such a path means that no
`defaults` are written, so that it is not managed. Characters that cannot be seen are written
as `\uXXXX`. What was left out is listed at the top of the file and on standard error. Archived projects and those marked
for deletion are not listed.

Without `--out` the policy goes to standard output, and nothing else does. With it, an existing
file is never overwritten.

## What a plan says

- **Change**: something to create, update or delete. Changes that widen visibility, touch
  forks, access requests or public jobs, stop requiring a successful pipeline or resolved
  threads, let more people or keys push, merge or create tags, or remove a protection are
  marked `sensitive`. So are a new branch protection that allows force push, and a new branch or
  tag rule that lets through more than an existing one that may match the same names, when
  either has a wildcard. Deleting a label is `destructive`: GitLab also removes it from issues
  and merge requests, and does not keep it. So is a change of an existing share, which removes it
  first. So is `ci.keep_latest_artifact: false`: the latest
  artifacts then expire like the others and GitLab deletes them. So are removing a variable, a
  webhook or a deploy key, and writing over the value of a variable or the token of a webhook;
  [variables, webhooks and deploy keys](secrets.md) says what else of them is `sensitive`.
- **Blocked**: a difference that cannot be applied. `unavailable.setting` means GitLab did
  not return the setting. Most often the role of the token is too low (use `Maintainer`);
  otherwise the edition, tier or version of GitLab lacks it. `conflict.visibility` means the
  project or group would be wider than its group, or a group narrower than something inside it.
  Members and shares add the codes explained in
  [groups, members and sharing](groups-and-members.md). `conflict.access-levels` means a rule allows users,
  groups or roles that cannot be sent back. `conflict.inherited` means a group owns the rule or
  label. `incomplete.rule` means a new branch protection lacks `push` or `merge`.
  `unknown.deploy-key` means a title that does not name exactly one deploy key with write
  access. A rule that holds users or groups on a side the policy declares is a
  `conflict.access-levels` too, and so is the removal of a branch or tag rule that holds users,
  groups, custom roles or anything else a plan cannot show: remove it by hand. Variables,
  webhooks and deploy keys add `missing.value`,
  `conflict.hidden`, `conflict.masked`, `conflict.duplicate` and `conflict.shared-title`.
  [Approvals and environments](approvals-and-environments.md) adds `conflict.rule-type`,
  `conflict.not-member` and `unknown.branch`.
- **Not read**: a project that could not be read.
- **Skipped**: a project that is archived, marked for deletion or has `manage: false`.
- **Excluded**: projects left out by `exclude`. Only their number is shown.

## What `apply` says

Every change ends in one outcome: `applied`, `failed` or `blocked`, with a `code` and a
`reason` for the last two. See [how changes are applied](how-changes-are-applied.md).

## Exit codes

| Code | Meaning |
| --- | --- |
| 0 | Nothing to do, or `apply` made every change. |
| 1 | There are pending changes or audit findings, or the changes were not confirmed. |
| 2 | Wrong usage or policy, or a project or group has moved. |
| 3 | Authentication or permission: no token, a rejected one, or a group it cannot see. |
| 4 | Something is blocked or could not be read, and nothing worse happened. |
| 5 | GitLab failed: unreachable, errors, rate limit or an unexpected answer. |

When several apply, the first of 5, 3, 2, 4, 1, 0 wins.

## JSON output

With `--format json`, standard output holds one JSON document, described by
[`schema/output.schema.json`](../schema/output.schema.json). Notes and warnings go to
standard error.

```json
{
  "schemaVersion": 1,
  "kitsuformVersion": "0.5.0",
  "command": "plan",
  "host": "https://gitlab.com",
  "exitCode": 1,
  "groups": [
    {
      "group": "my-company",
      "exitCode": 1,
      "result": {
        "changes": [
          {
            "id": "my-company/api#merge.method",
            "group": "my-company",
            "kind": "project",
            "path": "my-company/api",
            "targetId": 42,
            "key": "merge.method",
            "action": "update",
            "from": "merge",
            "to": "ff",
            "risk": "normal"
          }
        ],
        "blocked": [],
        "errors": [],
        "skipped": [],
        "scanned": 1,
        "excluded": 0,
        "ignored": 0
      }
    }
  ]
}
```

- `result` depends on the command: a plan, an apply (`outcomes` instead of `changes` and
  `blocked`), an audit (`findings` instead of `changes` and
  `blocked`) or a validation (`types` and `projects`).
- A group that failed has `error`, with `code` and `message`, instead of `result`. A
  failure of the whole run has `error` at the top and no groups.
- `kind` is `group` or `project`, and `path` its full path.
- A change of a member, share, label, webhook or deploy key that exists, or of a new member or
  share, has `subjectId`, the id of that user, group, label, webhook or key.
- `scanned` counts the projects that were compared or checked, and `ignored` the bot members
  that are left alone.
- `inspect config` adds `policy`, with each key, value, layer and place.
- `inspect instance` adds `instance`, with `version`, `edition`, `tier` and `token`.
