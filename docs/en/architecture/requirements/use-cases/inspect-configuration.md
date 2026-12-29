---
title: UC-02 inspectConfiguration()
description: Specification of the use case that shows what the policy asks of one group or project and where each value is written.
---

## Use-case information

| Attribute | Value |
| --- | --- |
| Identifier | UC-02 |
| Name | `inspectConfiguration()` |
| Primary actor | Policy author |
| Goal | Know which values apply to one target, and which line gives each |
| Precondition | The policy loads. No token is needed. |
| Successful postcondition | Each managed key is shown with its value, its layer and its place |
| Failure postcondition | The path or the policy is refused, with a reason |
| Command | `kitsuform inspect config` with one `--group` or one `--project` |

## Specification diagram

![UML state diagram specifying the inspectConfiguration conversation](../../../../_assets/diagrams/uc-inspect-configuration.svg)

[Open the PlantUML source](../../../../_assets/diagrams/sources/uc-inspect-configuration.puml)

## Detailed conversation

| Turn | Party | Exchange |
| --- | --- | --- |
| 1 | Policy author | Names exactly one group, subgroup or project |
| 2 | Kitsuform | Loads the policy as in [UC-01](validate-configuration.md) |
| 3 | Kitsuform | Resolves the layers for that target, and keeps the origin of each value |
| 4 | Policy author | Reads the values and the lines they come from |

## The answer comes from the file only

A project does not have to be written in the policy to be inspected: `defaults`
apply to it as well. Kitsuform does not ask GitLab whether it exists. The URL of a
webhook is shown in its hidden form, and a secret, an address from `url_from`
included, is shown as the name of its environment variable.

## Internal states

| State | Description | Responsibility |
| --- | --- | --- |
| `NamingTarget` | One path is given | Refuse none, or more than one |
| `Loading` | The policy is loaded | The same checks as UC-01 |
| `Resolving` | The layers are combined | Say which layer won, and where it is written |

## Connection with the operator context

- `POLICY_VALIDATED` → `inspectConfiguration()` → `POLICY_VALIDATED`

| Exit | Meaning |
| --- | --- |
| `0` | The values were shown |
| `2` | The path is in no declared group, the policy is not valid or an option is wrong |

## Vocabulary

**Policy author** names, reads.
**Kitsuform** resolves, attributes. It does not compare with GitLab.

## References

- [Policy resolution](../../behavior/policy-resolution.md)
- [Commands](../../../reference/commands.md)
- Code: [`src/commands/inspect-config.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/inspect-config.ts), [`src/config/resolve.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/resolve.ts)
