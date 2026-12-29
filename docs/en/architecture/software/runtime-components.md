---
title: Runtime components
description: What each folder of the Kitsuform source is responsible for, what it may use and which rules keep it apart.
---

![Component diagram: command line and library on top of the commands, then configuration, planning, applying, resource adapters, GitLab client and reports](../../../_assets/diagrams/runtime-components.svg)

[Open the PlantUML source](../../../_assets/diagrams/sources/runtime-components.puml)

## Responsibilities

| Component | Responsible for | Not responsible for |
| --- | --- | --- |
| [`cli/`](https://github.com/hector-ae21/kitsuform/tree/v1.x/src/cli) and [`cli.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/cli.ts) | Options, terminal, confirmation, choice of output, concealment, exit code | What a command does |
| [`commands/`](https://github.com/hector-ae21/kitsuform/tree/v1.x/src/commands) | The steps of each command, one module for each | Comparing or writing a resource |
| [`config/`](https://github.com/hector-ae21/kitsuform/tree/v1.x/src/config) | Files, shape, merging, layers and origin of each value | Anything GitLab says |
| [`plan/`](https://github.com/hector-ae21/kitsuform/tree/v1.x/src/plan) | Session, selection, building a plan, saved plans, the reading of `init` | Writing |
| [`apply/`](https://github.com/hector-ae21/kitsuform/tree/v1.x/src/apply) | Order, recheck, write, read back, one outcome for each change | How a family is written |
| [`resources/`](https://github.com/hector-ae21/kitsuform/tree/v1.x/src/resources) | One adapter for each family | The order between families |
| [`gitlab/`](https://github.com/hector-ae21/kitsuform/tree/v1.x/src/gitlab) | Address, requests, retries, pages, errors, facts of the instance | What an answer means for a policy |
| [`report/`](https://github.com/hector-ae21/kitsuform/tree/v1.x/src/report) | Text, JSON schema, escaping and concealment | Deciding an exit code |
| [`types/`](https://github.com/hector-ae21/kitsuform/tree/v1.x/src/types) | The shared types | Behavior |

## The contract of an adapter

Each family implements the same four operations. The interface is
`ResourceAdapter` in [`src/types/resources.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/types/resources.ts).

| Operation | Contacts GitLab | Result |
| --- | --- | --- |
| `read` | `GET` only | The state that is needed to compare |
| `plan` | No | Changes, and blocked differences with a reason |
| `apply` | Writes | The changes that did not go through |
| `verify` | `GET` only | For each change that GitLab does not hold, what it holds |

The registry gives the order in which the families are written. A new family is
added there. See [ADR-008](../decisions/adr-008-one-adapter-per-family.md).

## Rules that keep the parts apart

| Rule | How it is kept |
| --- | --- |
| Only the client contacts GitLab | [`scripts/verify-source-policy.mjs`](https://github.com/hector-ae21/kitsuform/blob/v1.x/scripts/verify-source-policy.mjs) refuses `fetch` anywhere else |
| Reading and writing are two objects | An adapter gets a reader to plan, and a writer only to apply |
| Only `executePlan` creates a writer | [`src/apply/execute.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/apply/execute.ts) is the one caller of `createWriter` |
| The keys of a policy are listed once | [`src/config/shape.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/shape.ts) feeds the loader, the schema and the tables of the documentation |
| The diagnostic codes are listed once | [`src/codes.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/codes.ts), compared with the source by a test |

## Cooperation in one run

1. `cli.ts` reads the options and calls one module of `commands/`.
2. The command loads the policy, then opens a session.
3. `plan/` walks over the groups, resolves the policy of each target and asks each
   adapter for its part.
4. For `apply`, the confirmation decides, and `apply/` carries out what is allowed.
5. `cli.ts` removes the secrets from the result, prints it and sets the exit code.
