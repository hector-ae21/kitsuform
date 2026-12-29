---
title: UC-09 applySavedPlan()
description: Specification of the use case that applies a reviewed plan only when GitLab still gives the same one.
---

## Use-case information

| Attribute | Value |
| --- | --- |
| Identifier | UC-09 |
| Name | `applySavedPlan()` |
| Primary actor | Change reviewer |
| Goal | Have exactly the reviewed plan applied, or nothing |
| Precondition | A [saved plan](save-plan.md), the same policy, the same version and a token of the same user with `api` |
| Successful postcondition | That of [UC-08](apply-plan.md), for the changes of the file |
| Failure postcondition | When a check fails, nothing is written |
| Command | `kitsuform apply --plan plan.json` |

## Specification diagram

![UML state diagram specifying the applySavedPlan conversation](../../../../_assets/diagrams/uc-apply-saved-plan.svg)

[Open the PlantUML source](../../../../_assets/diagrams/sources/uc-apply-saved-plan.puml)

## Detailed conversation

| Turn | Party | Exchange |
| --- | --- | --- |
| 1 | Change reviewer | Hands over the file |
| 2 | Kitsuform | Checks the file, the version, the policy, the expiry, the instance and the user |
| 3 | Kitsuform | Plans the saved selection again and compares it with the file |
| 4 | Kitsuform | Shows the plan and asks, as in UC-08 |
| 5 | Kitsuform | Writes, with the same check just before each family |
| 6 | Change reviewer | Reads the outcomes |

## The checks, in their order

| Check | Code |
| --- | --- |
| The file is JSON of at most 5 MB and matches the schema | `plan.invalid` |
| The version of Kitsuform and the digest of the policy are the same | `plan.mismatch` |
| It has not expired | `plan.expired` |
| The instance and the user of the token are the same | `plan.mismatch` |
| Every target can be read, and the changes and blocked differences are the same | `plan.stale` |

`--group`, `--project`, `--type` and `--rotate-secrets` are refused with `--plan`.
The file already holds the selection.

## Internal states

| State | Description | Responsibility |
| --- | --- | --- |
| `PresentingPlan` | A file is named | Take it as data that is not trusted |
| `Verifying` | Its bindings are checked | Fail before contacting GitLab when that is enough |
| `Replanning` | A fresh plan is compared | Accept only the same plan |
| `Confirming` | The question is open | The same as UC-08 |
| `Writing` | Families are written | The same as UC-08 |

## Connection with the operator context

- `PLAN_SAVED` → `applySavedPlan()` → `CHANGES_APPLIED`

| Exit | Meaning |
| --- | --- |
| `0` | Every change was applied |
| `1` | It was not confirmed. When the plan also has a blocked difference, the code is `4`. |
| `2` | A check of the table failed, or an option is wrong |
| `3` | There is no token, it lacks `api`, or GitLab refused something |
| `4` | Something was blocked |
| `5` | A change failed, or GitLab failed |

## Vocabulary

**Change reviewer** reviews, hands over, confirms.
**Kitsuform** verifies, plans again, compares, writes. It does not repair a plan
that no longer matches.

## References

- [Saved plan verification](../../behavior/plan-and-apply.md#applying-a-saved-plan)
- [ADR-005](../../decisions/adr-005-bind-a-saved-plan.md)
- Code: [`src/commands/apply.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/apply.ts), [`src/plan/saved.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/saved.ts)
