# Commands

No command of this version changes anything in GitLab.

| Command | What it does |
| --- | --- |
| `kitsuform plan` | Shows the settings that differ from the policy. |
| `kitsuform audit` | Reports projects that miss the `audit` rules of their group. |
| `kitsuform config validate` | Checks the policy. Needs no token and contacts nothing. |
| `kitsuform inspect instance` | Shows the version and edition of GitLab and the facts of the token. |

`--help` and `--version` work everywhere. An option that a command does not use is an error.

| Option | Commands | Meaning |
| --- | --- | --- |
| `--config <file>` | `plan`, `audit`, `config validate` | Policy file. Default `kitsuform.yml`. |
| `--host <url>` | `plan`, `audit`, `inspect instance` | Instance address. |
| `--group <path>` | `plan`, `audit` | Only this declared group. May be repeated. |
| `--project <path>` | `plan`, `audit` | Only this project, by path below its group or full path. |
| `--type <name>` | `plan`, `audit` | Only the projects declared with this type. |
| `--concurrency <n>` | `plan`, `audit` | Requests at once, 1 to 16. Default 4. |
| `--format text\|json` | all | Output format. Default `text`. |

The token is read from `KITSUFORM_TOKEN`, or else `GITLAB_TOKEN`. A warning is written to
standard error when it expires within 14 days.

## What a plan says

- **Change**: a setting whose value differs. Changes that widen visibility, touch forks,
  access requests or public jobs, or stop requiring a successful pipeline or resolved
  threads are marked `sensitive`.
- **Blocked**: a difference that cannot be applied. `unavailable.setting` means GitLab did
  not return the setting. Most often the role of the token is too low (use `Maintainer`);
  otherwise the edition, tier or version of GitLab lacks it. `conflict.visibility` means the
  project would be wider than its group.
- **Not read**: a project that could not be read.
- **Skipped**: a project that is archived, marked for deletion or has `manage: false`.
- **Excluded**: projects left out by `exclude`. Only their number is shown.

## Exit codes

| Code | Meaning |
| --- | --- |
| 0 | Nothing to do. |
| 1 | There are pending changes or audit findings. |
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
  "kitsuformVersion": "0.1.0",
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
            "project": "my-company/api",
            "key": "merge.method",
            "from": "merge",
            "to": "ff",
            "risk": "normal"
          }
        ],
        "blocked": [],
        "errors": [],
        "skipped": [],
        "scanned": 1,
        "excluded": 0
      }
    }
  ]
}
```

- `result` depends on the command: a plan, an audit (`findings` instead of `changes` and
  `blocked`) or a validation (`types` and `projects`).
- A group that failed has `error`, with `code` and `message`, instead of `result`. A
  failure of the whole run has `error` at the top and no groups.
- `scanned` counts the projects that were compared or checked.
- `inspect instance` adds `instance`, with `version`, `edition`, `tier` and `token`.
