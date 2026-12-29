---
title: Project and group selection
description: How Kitsuform finds the groups and projects of a run, which ones it leaves out and what it says about them.
---

![Activity diagram that takes the declared groups, lists their projects, and leaves out, counts, skips or visits each one](../../../_assets/diagrams/target-selection.svg)

[Open the PlantUML source](../../../_assets/diagrams/sources/target-selection.puml)

## Selectors

| Selector | Effect | An unknown value |
| --- | --- | --- |
| `--group` | Only those declared groups. It can be repeated. | `usage.unknown-group` |
| `--project` | Only that project, by its full path or its path below the group | `usage.unknown-project` |
| `--type` | Only the projects that the policy gives that type | `usage.unknown-type` |

With `--project` or `--type`, the settings, members and shares of the groups are
left out of the plan, because the selection is about projects.

## What is left out, and what is said

| Reason | Where it comes from | How it is reported |
| --- | --- | --- |
| It does not match a selector | Command line | Not at all: it was not asked for |
| It matches `exclude` | Policy | Counted |
| Pending deletion | GitLab | Named, with the reason |
| Archived | GitLab | Named, with the reason |
| `manage: false` | Policy | Named, with the reason |

## What does not exist is an error

A project that is declared and that the group does not have fails that group with
`config.unknown-project`. A subgroup does the same with `config.unknown-subgroup`.
A renamed project is therefore noticed, and not taken for one without a policy.

## One group does not stop the others

Declared groups are visited one after another, and the projects of a group at the
same time, up to the number of requests that `--concurrency` allows. A group that
fails is reported with its error, and the next one goes on. A project that cannot be
read is reported by itself and the rest of the group stays valid.

## Evidence

- [`src/plan/walk.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/walk.ts), [`src/plan/tree.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/tree.ts), [`src/gitlab/discover.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/gitlab/discover.ts)
- [`cli.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/cli.test.ts): "selectors narrow the run and unknown ones are usage errors"
- [`cli.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/cli.test.ts): "a declared project the group does not have is an error"
- [`config.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/config.test.ts): "exclude patterns"
- [`groups.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/groups.test.ts): "--project and --type leave groups out"
