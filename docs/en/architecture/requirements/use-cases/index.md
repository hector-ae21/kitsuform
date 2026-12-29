---
title: Use-case specifications
description: The nine use cases of Kitsuform 1.x, each specified as a conversation with its preconditions, its states and its exits.
nav: Use-case catalog
---

Each page has the same parts: a table with the facts, a diagram of the
conversation, the turns, the internal states, and the states of the
[operator context](../operator-context.md) where it can end.

| Use case | Primary actor | Ends in |
| --- | --- | --- |
| [UC-01 `validateConfiguration()`](validate-configuration.md) | Policy author | `POLICY_VALIDATED` |
| [UC-02 `inspectConfiguration()`](inspect-configuration.md) | Policy author | `POLICY_VALIDATED` |
| [UC-03 `inspectInstance()`](inspect-instance.md) | Group operator | `INSTANCE_KNOWN` |
| [UC-04 `initConfiguration()`](init-configuration.md) | Policy author | `POLICY_VALIDATED` |
| [UC-05 `auditProjects()`](audit-projects.md) | Group operator | `FINDINGS_REPORTED` |
| [UC-06 `planChanges()`](plan-changes.md) | Group operator | `PLAN_PRESENTED` |
| [UC-07 `savePlan()`](save-plan.md) | Group operator | `PLAN_SAVED` |
| [UC-08 `applyPlan()`](apply-plan.md) | Group operator | `CHANGES_APPLIED` |
| [UC-09 `applySavedPlan()`](apply-saved-plan.md) | Change reviewer | `CHANGES_APPLIED` |

## How to read the diagrams

- Each arrow inside the large box is one turn. The note says who acts, in bold.
- The small boxes are the internal states. Each page names them in a table.
- An arrow that leaves the box ends in a state of the operator context. An orange
  one is the end when the goal was not reached.

## Exit codes

When several situations apply, the first of `5`, `3`, `2`, `4`, `1`, `0` wins. The
rule is in [`src/exit.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/exit.ts), and the meaning of each code in
[exit codes](../../../reference/exit-codes.md).
