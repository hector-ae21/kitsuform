---
title: UC-06 planChanges()
description: Specification of the use case that compares a policy with GitLab and lists every difference without writing.
---

## Use-case information

| Attribute | Value |
| --- | --- |
| Identifier | UC-06 |
| Name | `planChanges()` |
| Primary actor | Group operator, or a CI/CD job |
| Goal | Know everything that differs from the policy |
| Precondition | The policy loads, and a token with `read_api` or `api` is available |
| Successful postcondition | Every difference is a change or a blocked difference, and what was skipped or unread is named |
| Failure postcondition | The error is reported. The groups that could be read keep their plan. |
| Command | `kitsuform plan` |

## Specification diagram

![UML state diagram specifying the planChanges conversation](../../../../_assets/diagrams/uc-plan-changes.svg)

[Open the PlantUML source](../../../../_assets/diagrams/sources/uc-plan-changes.puml)

## Detailed conversation

| Turn | Party | Exchange |
| --- | --- | --- |
| 1 | Group operator | Asks what differs, for all the groups or for a selection |
| 2 | Kitsuform | Loads the policy, then checks the address, the token and the instance |
| 3 | Kitsuform | Finds the groups and projects, and reads the families that the policy declares |
| 4 | Kitsuform | Compares, and gives each difference an action and a risk, or a code and a reason |
| 5 | Group operator | Reads the plan |

## What a plan contains

| Part | Content |
| --- | --- |
| Changes | Action, key, value before and after, and the risk |
| Blocked | What was asked for, a code and a reason |
| Skipped | Projects that are archived, pending deletion or not managed |
| Excluded | How many projects match `exclude` |
| Not read | The groups and projects that failed, with the error |
| Notes | Warnings, bots left alone and secrets that were not compared |

## Secrets in a plan

The value of a variable is compared in memory and never shown. A plan that lacks
an environment variable named by the policy reports `missing.value`. With
`--allow-missing-values` it goes on without that comparison and says how many
were not made. A webhook whose `url_from` variable is absent is left out, with a
warning. That is what the CI/CD component does.

## Internal states

| State | Description | Responsibility |
| --- | --- | --- |
| `ChoosingScope` | The selection is given | Know which declared groups take part |
| `Connecting` | The session is opened | Check the host of the policy before any request |
| `Observing` | GitLab is read | Send only `GET` requests |
| `Comparing` | Differences are classified | Leave no difference out |

## Connection with the operator context

- `POLICY_VALIDATED` → `planChanges()` → `PLAN_PRESENTED`

| Exit | Meaning |
| --- | --- |
| `0` | Nothing differs |
| `1` | There are changes |
| `2` | The policy, the selection or an option is not valid |
| `3` | There is no token, or GitLab refused it or a group |
| `4` | Something is blocked, or a project could not be read |
| `5` | GitLab failed |

## Vocabulary

**Group operator** asks, narrows, reads.
**Kitsuform** observes, compares, classifies. It does not write.

## References

- [Review a plan](../../../guides/review-a-plan.md)
- [Plan and apply](../../behavior/plan-and-apply.md)
- Code: [`src/commands/plan.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/plan.ts), [`src/plan/build.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/build.ts)
