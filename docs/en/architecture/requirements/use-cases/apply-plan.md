---
title: UC-08 applyPlan()
description: Specification of the use case that shows a plan, asks, writes it to GitLab and reads back what it holds.
---

## Use-case information

| Attribute | Value |
| --- | --- |
| Identifier | UC-08 |
| Name | `applyPlan()` |
| Primary actor | Group operator, or a CI/CD job |
| Goal | Bring GitLab to the policy |
| Precondition | The policy loads, and a token with the `api` scope and a sufficient role is available |
| Successful postcondition | Each change is `applied`, and was read back |
| Failure postcondition | Each change that was not made is `failed` or `blocked`, with a reason. What was made stays. |
| Command | `kitsuform apply` |

## Specification diagram

![UML state diagram specifying the applyPlan conversation](../../../../_assets/diagrams/uc-apply-plan.svg)

[Open the PlantUML source](../../../../_assets/diagrams/sources/uc-apply-plan.puml)

## Detailed conversation

| Turn | Party | Exchange |
| --- | --- | --- |
| 1 | Group operator | Asks to apply, for all the groups or for a selection |
| 2 | Kitsuform | Makes the plan as in [UC-06](plan-changes.md), after refusing a token without `api` |
| 3 | Kitsuform | Shows the plan, names the instance and asks |
| 4 | Group operator | Answers, and types the path of each group with destructive changes |
| 5 | Kitsuform | Reads each family again, writes it and reads it back |
| 6 | Group operator | Reads the outcomes |

## Two confirmations

| Situation | What is needed |
| --- | --- |
| Changes, at a terminal | The answer yes. The default is no. |
| Changes, without a terminal | `--yes` |
| Destructive changes, at a terminal | Also the path of the group, typed, or `--allow-destructive` |
| Destructive changes, with `--yes` | Also `--allow-destructive` |

A group whose destructive changes were not authorized is refused as a whole
(`destructive.not-allowed`), and the other groups go on. When nothing differs,
nothing is asked.

## Internal states

| State | Description | Responsibility |
| --- | --- | --- |
| `ChoosingScope` | The selection is given | The same as UC-06 |
| `Planning` | The plan is made | Send only `GET` requests until the answer |
| `Confirming` | The question is open | Write nothing without a yes |
| `Writing` | Families are written in order | Check just before, and read back after |

## Connection with the operator context

- `POLICY_VALIDATED` → `applyPlan()` → `CHANGES_APPLIED`

| Exit | Meaning |
| --- | --- |
| `0` | Every change was applied, or nothing differs |
| `1` | It was not confirmed. When the plan also has a blocked difference, the code is `4`. |
| `2` | The policy, the selection or an option is not valid |
| `3` | There is no token, it lacks `api`, or GitLab refused something |
| `4` | Something was blocked, or a project could not be read |
| `5` | A change failed, or GitLab failed |

## Vocabulary

**Group operator** asks, reads, confirms.
**Kitsuform** plans, asks, checks, writes, verifies. It does not undo.

## References

- [How changes are applied](../../../reference/apply-behavior.md)
- [Plan and apply](../../behavior/plan-and-apply.md)
- Code: [`src/commands/apply.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/apply.ts), [`src/cli/confirm.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/cli/confirm.ts), [`src/apply/group.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/apply/group.ts)
