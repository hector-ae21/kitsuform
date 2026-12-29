---
title: JSON output and schemas
description: The JSON document of a run and the published schemas of the policy, the report and saved plans.
---

With `--format json`, standard output holds one JSON document. It always has
`warnings`, a list of `code` and `message` that is empty when there is nothing to
warn of. Warnings and other notes also go to standard error. `init` has no
`--format`.

```json
{
  "schemaVersion": 1,
  "kitsuformVersion": "1.3.0",
  "command": "plan",
  "host": "https://gitlab.com",
  "exitCode": 1,
  "warnings": [],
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
        "ignoredBots": 0
      }
    }
  ]
}
```

- `host` is `null` when the run contacts no instance, as in `config validate`, or
  stops before it knows the address.
- `result` depends on the command: a plan, an apply (`outcomes` instead of
  `changes` and `blocked`), an audit (`findings` instead of `changes` and
  `blocked`) or a validation (`types` and `projects`).
- A group that failed has `error`, with `code` and `message`, instead of `result`.
  A failure of the whole run has `error` at the top and no groups.
- `kind` is `group` or `project`, and `path` its full path.
- A change has an `action`, which is `create`, `update` or `delete`, and a
  `risk`, which is `normal`, `sensitive` or `destructive`. Some also have a
  `note`, a text for people about what the change involves.
- A blocked difference has the `id`, `group`, `kind`, `path` and `key` of a
  change, with `to`, what was asked for, a [`code`](codes.md) and a `reason`.
- An outcome of `apply` has a `status`, which is `applied`, `failed` or
  `blocked`. An entry of `errors` has `kind`, `path`, `code` and `message`.
- A change of a member, share, label, webhook or deploy key that exists, or of a
  new member or share, has `subjectId`, the id of that user, group, label, webhook
  or key.
- `scanned` counts the projects that were compared or checked, and `ignoredBots`
  the bot members that are left alone.
- A skipped project has `path` and `reason`, which is `archived`,
  `pending-deletion` or `unmanaged`. A finding of an audit has `path`,
  `code`, which is the rule it misses, and `message`.
- `inspect config` adds `policy`, with each key, value, layer and place.
- `inspect instance` adds `instance`, with `version`, `edition`, `tier` and
  `token`.

The `kind`, `path` and `targetId` fields replaced `project` and `projectId` in
0.3.0.

Since 0.5.0, a saved plan also keeps, in `identity`, the ids of the users and
groups and the fingerprints of the deploy keys that a protection names.

## Schemas

| Schema | Describes |
| --- | --- |
| [`config.schema.json`](https://github.com/hector-ae21/kitsuform/blob/v1.3.0/schema/config.schema.json) | The policy file. |
| [`output.schema.json`](https://github.com/hector-ae21/kitsuform/blob/v1.3.0/schema/output.schema.json) | The JSON document of a run. |
| [`plan.schema.json`](https://github.com/hector-ae21/kitsuform/blob/v1.3.0/schema/plan.schema.json) | A saved plan. Since 0.2.0. |

The three are also in the npm package, under `schema/`.
