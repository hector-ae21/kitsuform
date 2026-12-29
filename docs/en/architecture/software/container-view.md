---
title: Container view
description: The process, files and interfaces that take part in a run of Kitsuform, and what crosses between them.
---

Kitsuform is one process. It starts, does one command and ends. Everything it needs
comes in as a file, an environment variable or an answer of GitLab.

![Container diagram with Kitsuform between the policy files, environment, saved plan and output on a trusted machine, and the GitLab REST and GraphQL APIs](../../../_assets/diagrams/container-view.svg)

[Open the PlantUML source](../../../_assets/diagrams/sources/container-view.puml)

## Elements

| Element | Kind | Responsibility |
| --- | --- | --- |
| Command line | Node.js executable | Read options, ask, print and set the exit code |
| Library | ES module, in the process of the caller | Load a policy and return a plan as data |
| Policy files | YAML | State what is wanted |
| Environment | Process variables | Give the address, the token and the secrets that the policy names |
| Saved plan | JSON file | Carry a reviewed plan to a later run |
| Output | Text or one JSON document | Report the result on standard output, and notes on standard error |
| GitLab | REST v4 and GraphQL | Hold the state |

## Connections

| From | To | Form | When |
| --- | --- | --- | --- |
| Kitsuform | Policy files | File read | Every command but `init` and `inspect instance` |
| Kitsuform | REST API | HTTPS `GET` | Every command but `config validate` and `inspect config` |
| Kitsuform | REST API | HTTPS `POST`, `PUT`, `PATCH`, `DELETE` | `apply`, after the confirmation |
| Kitsuform | GraphQL API | HTTPS `POST` | `apply`, to change a branch rule in place |
| Kitsuform | Saved plan | File write | `plan --out` |
| Kitsuform | Saved plan | File read | `apply --plan` |

There is no cache, lock file or state file. See
[ADR-002](../decisions/adr-002-no-local-state.md).

## Two entrances, one path

The command line and the library use the same loading and the same planning. The
library returns errors as `KitsuformError` and `GitLabError`, and removes the token
and the values of the secrets from the plan it returns, as the command line does.

Evidence: [`src/cli.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/cli.ts), [`src/index.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/index.ts), [`src/plan/groups.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/groups.ts) and
[`e2e.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/e2e.test.ts): "the library exports loading and planning".
