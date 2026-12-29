---
title: Review a plan
description: Read changes, risk marks and blocked differences before you apply them.
---

```console
kitsuform plan
```

## Check the coverage first

Read the totals at the end of each group. A project that could not be read is
under `Not read`. A plan with unread projects cannot be saved.

Check the number of excluded and skipped projects. It should be what you expect.

## Then the risk marks

Start with `destructive`, then `sensitive`, then the rest.

| Mark | Examples |
| --- | --- |
| `destructive` | Deleting a label, variable, webhook or deploy key. Changing an existing share. Writing over the value of a variable or the token of a webhook. `ci.keep_latest_artifact: false`. Removing a member. |
| `sensitive` | Wider visibility. No longer requiring a successful pipeline or resolved threads. Letting more people or keys push, merge or create tags. Removing a protection. A new webhook. |

A destructive change removes something or makes GitLab discard data. `apply`
needs more than a yes for it.

The full rules are in [commands](../reference/commands.md#what-a-plan-says).

## Then what is blocked

A blocked difference is not applied. Its [code](../reference/codes.md) says why.
`unavailable.setting` often means the role of the token is too low.

## Keep what you reviewed

*Available since 0.2.0.*

```console
kitsuform plan --out plan.json --expires-in 30
kitsuform apply --plan plan.json
```

`apply --plan` reads GitLab again and plans again. If a change or a blocked
difference differs, nothing is applied and the exit code is `2`. It still asks
before writing.

The file holds names and settings of your projects. Keep it as private as the
projects. It never holds the token or a secret. On Linux and macOS only its owner
can read it. Windows ignores that, so keep it in a folder only you can read.
