---
title: UC-01 validateConfiguration()
description: Specification of the use case that checks a policy and its imports without a token and without contacting GitLab.
---

## Use-case information

| Attribute | Value |
| --- | --- |
| Identifier | UC-01 |
| Name | `validateConfiguration()` |
| Primary actor | Policy author |
| Goal | Know whether a policy loads, and where it does not |
| Precondition | A policy file exists. No token is needed. |
| Successful postcondition | The types and declared projects of each group are shown |
| Failure postcondition | Every problem that was found is shown, with its file and line where it has one |
| Command | `kitsuform config validate` |

## Specification diagram

![UML state diagram specifying the validateConfiguration conversation](../../../../_assets/diagrams/uc-validate-configuration.svg)

[Open the PlantUML source](../../../../_assets/diagrams/sources/uc-validate-configuration.puml)

## Detailed conversation

| Turn | Party | Exchange |
| --- | --- | --- |
| 1 | Policy author | Names the file with `--config`, or takes `kitsuform.yml` |
| 2 | Kitsuform | Reads the file and its imports, and looks for a GitLab token in the raw text first |
| 3 | Kitsuform | Checks keys, values and references, and collects the problems |
| 4 | Policy author | Reads the summary of each group, or the list of problems |

## What it cannot tell

The command contacts nothing. A policy that is valid here can still name a group,
a project, a user or a branch that GitLab does not have. The first
[plan](plan-changes.md) says that.

## Internal states

| State | Description | Responsibility |
| --- | --- | --- |
| `PresentingPolicy` | The file is named | Decide which file is the entry |
| `Loading` | The files are read | Stay inside the directory of the entry file, and refuse a token |
| `Checking` | The text has become data | Report all the problems, not only the first |

## Connection with the operator context

- `NO_POLICY` → `validateConfiguration()` → `POLICY_VALIDATED`

| Exit | Meaning |
| --- | --- |
| `0` | The policy loads |
| `2` | It cannot be read (`config.unreadable`) or has a problem (`config.invalid`), or an option is wrong |

## Vocabulary

**Policy author** names, reads, corrects.
**Kitsuform** reads, checks, reports. It does not correct the file.

## References

- [Configuration loading](../../behavior/configuration-loading.md)
- [Policy file](../../../reference/policy-file.md)
- Code: [`src/commands/config.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/config.ts), [`src/config/load.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/load.ts)
