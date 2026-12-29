---
title: UC-04 initConfiguration()
description: Specification of the use case that writes a first policy from what a GitLab group holds now.
---

## Use-case information

| Attribute | Value |
| --- | --- |
| Identifier | UC-04 |
| Name | `initConfiguration()` |
| Primary actor | Policy author |
| Goal | Start from a policy that already describes a group |
| Precondition | A token that can read the group |
| Successful postcondition | A policy that loads is written to a new file or to standard output, with the list of what was left out |
| Failure postcondition | No file is written |
| Command | `kitsuform init --group my-company` |

## Specification diagram

![UML state diagram specifying the initConfiguration conversation](../../../../_assets/diagrams/uc-init-configuration.svg)

[Open the PlantUML source](../../../../_assets/diagrams/sources/uc-init-configuration.puml)

## Detailed conversation

| Turn | Party | Exchange |
| --- | --- | --- |
| 1 | Policy author | Names one group, and a file with `--out` if one is wanted |
| 2 | Kitsuform | Reads the group, its subgroups and its projects |
| 3 | Kitsuform | Puts in `defaults` what most projects share, and the rest in each project |
| 4 | Kitsuform | Loads the text it wrote, as every other command would |
| 5 | Policy author | Reads the policy and what was left out |

## What goes into the defaults

A value goes into `defaults` when at least two projects have it and they are more
than half of them. A project that differs says so in its own entry.

## What is left out

- Members, shared groups, CI/CD variables, webhooks and deploy keys, always. They name
  people or may need a secret. A protected branch still names its deploy keys by title.
- A text that looks like a secret, wherever it is.
- What GitLab did not let the token read.
- Push rules, approvals and protected environments, on Community Edition or where
  the instance says that it has no license.

What was read and could not be written is listed, one line for each.

## Internal states

| State | Description | Responsibility |
| --- | --- | --- |
| `NamingGroup` | One group is named | Refuse to start without one |
| `Reading` | GitLab is read | Send only `GET` requests |
| `Composing` | The policy is written | Leave out what may be a secret |
| `Proving` | The policy is loaded | Never hand over a file that does not load |

## Connection with the operator context

- `NO_POLICY` → `initConfiguration()` → `POLICY_VALIDATED`

| Exit | Meaning |
| --- | --- |
| `0` | The policy was written |
| `2` | The file exists (`init.exists`) or cannot be written (`init.unwritable`), or an option is wrong |
| `3` | There is no token, or GitLab refused it or the group |
| `4` | Something that is needed could not be read |
| `5` | GitLab failed |

An existing file is never replaced, and a link is not followed.

## Vocabulary

**Policy author** names, reviews, keeps.
**Kitsuform** reads, composes, proves. It does not judge whether what exists is good.

## References

- [Adopt an existing group](../../../guides/adopt-a-group.md)
- [Realization of `init`](../../software/use-case-realizations.md#initconfiguration)
- Code: [`src/commands/init.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/init.ts), [`src/plan/snapshot.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/snapshot.ts)
