---
title: UC-05 auditProjects()
description: Specification of the read-only use case that reports the projects without a description, topics or a type.
---

## Use-case information

| Attribute | Value |
| --- | --- |
| Identifier | UC-05 |
| Name | `auditProjects()` |
| Primary actor | Group operator |
| Goal | Learn which projects do not meet the audit rules |
| Precondition | The policy loads, and a token is available |
| Successful postcondition | Each rule that a project misses is one finding, with the path of the project |
| Failure postcondition | What could not be read is reported, and never counted as a pass |
| Command | `kitsuform audit` |

## Specification diagram

![UML state diagram specifying the auditProjects conversation](../../../../_assets/diagrams/uc-audit-projects.svg)

[Open the PlantUML source](../../../../_assets/diagrams/sources/uc-audit-projects.puml)

## Detailed conversation

| Turn | Party | Exchange |
| --- | --- | --- |
| 1 | Group operator | Asks for the audit, of all the groups or of a selection |
| 2 | Kitsuform | Lists the projects, and leaves out the excluded, archived and unmanaged ones |
| 3 | Kitsuform | Checks each project against the rules of its group |
| 4 | Group operator | Reads the findings |

## What is checked

| Rule under `audit` | Finding when |
| --- | --- |
| `require_description` | The project has no description |
| `require_topics` | It has no topic |
| `max_topics` | It has more topics than the limit |
| `require_type` | The policy gives it no `type` |

The first three come from GitLab. The type comes only from the policy. A group
without rules has nothing to check, and the run warns with `audit.no-rules`.

## A finding is not a change

A finding never becomes part of a plan. To have a description written, declare it
in the policy.

## Internal states

| State | Description | Responsibility |
| --- | --- | --- |
| `ChoosingScope` | The selection is given | Refuse a group or a type that does not exist |
| `Discovering` | The projects are listed | Say which ones were left out, and why |
| `Checking` | The rules are applied | Treat an absent attribute as unread, not as a pass |

## Connection with the operator context

- `POLICY_VALIDATED` → `auditProjects()` → `FINDINGS_REPORTED`

| Exit | Meaning |
| --- | --- |
| `0` | No finding |
| `1` | There are findings |
| `2` | The policy, the selection or an option is not valid |
| `3` | There is no token, or GitLab refused it or a group |
| `4` | A project could not be checked |
| `5` | GitLab failed |

## Vocabulary

**Group operator** asks, reads, decides.
**Kitsuform** discovers, checks, reports. It proposes no remedy.

## References

- [Project and group selection](../../behavior/target-selection.md)
- [Commands](../../../reference/commands.md)
- Code: [`src/commands/audit.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/audit.ts), [`src/plan/walk.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/walk.ts)
