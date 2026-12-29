---
title: Use-case realizations
description: Which modules of Kitsuform carry out planning, applying a saved plan and writing a first policy, and in which order.
---

These diagrams show the code behind three use cases. The others are parts of them.

## `planChanges()`

![Sequence diagram from the plan command through the builder, the walk, the resolver and the adapters to the GitLab client](../../../_assets/diagrams/realization-plan.svg)

[Open the PlantUML source](../../../_assets/diagrams/sources/realization-plan.puml)

`walk.ts` knows about groups and projects, and nothing of the families. `build.ts`
knows about families, and nothing of how a project was found. `audit` uses the
same walk with another visitor, so both commands see the same projects.

## `applySavedPlan()`

![Sequence diagram where the apply command reads and checks the saved plan, opens a session, plans again, compares, asks and executes](../../../_assets/diagrams/realization-apply-saved-plan.svg)

[Open the PlantUML source](../../../_assets/diagrams/sources/realization-apply-saved-plan.puml)

What is applied is the fresh plan, once it is equal to the saved one. The file is
never the source of a write. [UC-08](../requirements/use-cases/apply-plan.md)
follows the same path without the calls to `saved.ts`.

## `initConfiguration()`

![Sequence diagram where the init command opens a session, reads a snapshot of the group, loads the text from a temporary file and writes it](../../../_assets/diagrams/realization-init.svg)

[Open the PlantUML source](../../../_assets/diagrams/sources/realization-init.puml)

The temporary file is removed whether or not the policy loads.

## From use case to module

| Use case | Command module | Main collaborators |
| --- | --- | --- |
| UC-01 | [`src/commands/config.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/config.ts) | `config/load.ts`, `config/validate.ts`, `config/shape.ts` |
| UC-02 | [`src/commands/inspect-config.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/inspect-config.ts) | `config/resolve.ts` |
| UC-03 | [`src/commands/inspect.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/inspect.ts) | `plan/session.ts`, `gitlab/instance.ts` |
| UC-04 | [`src/commands/init.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/init.ts) | `plan/snapshot.ts`, `config/load.ts` |
| UC-05 | [`src/commands/audit.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/audit.ts) | `plan/walk.ts` |
| UC-06 | [`src/commands/plan.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/plan.ts) | `plan/build.ts`, `plan/tree.ts`, `resources/` |
| UC-07 | [`src/commands/plan.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/plan.ts) | `plan/saved.ts` |
| UC-08 | [`src/commands/apply.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/apply.ts) | `cli/confirm.ts`, `apply/execute.ts`, `apply/group.ts` |
| UC-09 | [`src/commands/apply.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/apply.ts) | `plan/saved.ts`, and those of UC-08 |
