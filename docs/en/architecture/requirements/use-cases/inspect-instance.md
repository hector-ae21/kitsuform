---
title: UC-03 inspectInstance()
description: Specification of the use case that shows the facts of a GitLab instance and of the token in use.
---

## Use-case information

| Attribute | Value |
| --- | --- |
| Identifier | UC-03 |
| Name | `inspectInstance()` |
| Primary actor | Group operator |
| Goal | Know which GitLab answers, and what the token is |
| Precondition | A token is in the environment. No policy is needed. |
| Successful postcondition | The version, edition and plan, and the kind, scopes and expiry of the token are shown |
| Failure postcondition | The reason is reported without the token |
| Command | `kitsuform inspect instance` |

## Specification diagram

![UML state diagram specifying the inspectInstance conversation](../../../../_assets/diagrams/uc-inspect-instance.svg)

[Open the PlantUML source](../../../../_assets/diagrams/sources/uc-inspect-instance.puml)

## Detailed conversation

| Turn | Party | Exchange |
| --- | --- | --- |
| 1 | Group operator | Names an instance with `--host`, or takes the address from the environment |
| 2 | Kitsuform | Asks GitLab for the facts of the token |
| 3 | Kitsuform | Asks for the version, the edition and the plan |
| 4 | Group operator | Reads the facts and the warnings |

## What it warns about

| Warning | When |
| --- | --- |
| `auth.expiring` | The token expires within 14 days |
| `instance.unsupported-version` | GitLab is older than 18.0.0 |

Neither one changes the exit code. The same checks open every command that
contacts GitLab, so the warnings appear there too.

## Internal states

| State | Description | Responsibility |
| --- | --- | --- |
| `NamingInstance` | The address is chosen | Accept HTTPS, or HTTP on the local machine |
| `Authenticating` | The token is checked | Refuse one that is absent, inactive or without a scope that reads |
| `Measuring` | The instance is asked for its facts | Say `unknown` instead of guessing |

## Connection with the operator context

- `NO_POLICY` → `inspectInstance()` → `INSTANCE_KNOWN`

| Exit | Meaning |
| --- | --- |
| `0` | The facts were shown |
| `2` | The address is not valid, or the instance answers with a redirect |
| `3` | There is no token, or GitLab does not accept it |
| `5` | GitLab failed or did not answer |

## Vocabulary

**Group operator** names, reads.
**Kitsuform** asks, reports. It does not say which commands will work.

## References

- [Instance, edition and plan detection](../../behavior/instance-detection.md)
- [Create a token](../../../getting-started/token.md)
- Code: [`src/commands/inspect.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/inspect.ts), [`src/plan/session.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/session.ts), [`src/gitlab/instance.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/gitlab/instance.ts)
