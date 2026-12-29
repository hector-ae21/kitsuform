---
title: UC-07 savePlan()
description: Specification of the use case that writes a plan to a file which apply accepts for a limited time.
---

## Use-case information

| Attribute | Value |
| --- | --- |
| Identifier | UC-07 |
| Name | `savePlan()` |
| Primary actor | Group operator |
| Goal | Have a plan reviewed now and applied later, unchanged |
| Precondition | That of [UC-06](plan-changes.md), and a directory that can be written |
| Successful postcondition | A JSON file holds the plan and what it is bound to |
| Failure postcondition | No file is written, and the reason is reported |
| Command | `kitsuform plan --out plan.json` |

## Specification diagram

![UML state diagram specifying the savePlan conversation](../../../../_assets/diagrams/uc-save-plan.svg)

[Open the PlantUML source](../../../../_assets/diagrams/sources/uc-save-plan.puml)

## Detailed conversation

| Turn | Party | Exchange |
| --- | --- | --- |
| 1 | Group operator | Names the file, and its duration with `--expires-in` |
| 2 | Kitsuform | Makes the plan as in UC-06 |
| 3 | Kitsuform | Adds the version, the address, the user, the digest of the policy, the selection and the expiry |
| 4 | Kitsuform | Refuses to write a text that holds the token or a value from the environment |
| 5 | Group operator | Gives the file to the reviewer |

## Duration

A plan is valid for 60 minutes. `--expires-in` accepts from 1 to 10080 minutes,
which is seven days, and only together with `--out`.

## The file is private, but not sealed

It is written for its owner only where the system supports that. It is neither
signed nor encrypted, and it holds names and settings of private projects.
[UC-09](apply-saved-plan.md) does not trust it: it compares it with a fresh plan.

## Internal states

| State | Description | Responsibility |
| --- | --- | --- |
| `ChoosingScope` | The selection and the file are given | Refuse `--allow-missing-values` with `--out` |
| `Planning` | The plan is made | The same as UC-06 |
| `Sealing` | The bindings are added | Say what the plan is valid for |
| `Screening` | The texts are searched | Keep the token and the secrets out of the file |

## Connection with the operator context

- `POLICY_VALIDATED` → `savePlan()` → `PLAN_SAVED`

| Exit | Meaning |
| --- | --- |
| `0`, `1`, `4` | As the plan. A blocked difference does not prevent saving. |
| `2` | The file cannot be written (`plan.unwritable`), or as in UC-06 |
| `3`, `5` | As in UC-06 |

A plan that could not read every target is not saved. The run warns with
`plan.not-saved` and exits as that plan does.

## Vocabulary

**Group operator** asks, names, hands over.
**Kitsuform** plans, binds, screens, writes.

## References

- [Saved plan states](../../behavior/state-models.md#a-saved-plan)
- [ADR-005](../../decisions/adr-005-bind-a-saved-plan.md)
- Code: [`src/plan/saved.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/saved.ts), [`src/commands/plan.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/plan.ts)
