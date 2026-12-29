---
title: Trust and data flow
description: What Kitsuform trusts, what it checks, and which data leaves the machine where it runs.
---

![Data-flow diagram: token, named secrets and policy enter a trusted machine, a saved plan is checked when read, and output and requests leave it](../../../_assets/diagrams/trust-and-data-flow.svg)

[Open the PlantUML source](../../../_assets/diagrams/sources/trust-and-data-flow.puml)

This page shows the boundaries. The [threat model](../../security/threat-model.md)
lists what is refused and what is not covered.

## What is trusted

| Element | Trusted for | Not trusted for |
| --- | --- | --- |
| The person or job that runs it | Everything it does with its token | Nothing is checked about who it is |
| The policy that is applied | What is wanted, and where a secret goes | The address of GitLab, and holding a secret |
| The GitLab of the address | Receiving the token and the secrets | Its texts, its redirects and its success answers |
| A saved plan | Nothing by itself | It is compared with a fresh plan |
| An import | The same as the policy | Leaving the directory of the entry file |

## Who may run each command

Kitsuform has no users or roles of its own. What a run may do is what its token may
do, and who can start it is decided outside: by who holds the token, and by the
protection of the CI/CD job. The [guide for CI](../../guides/run-in-ci.md) shows how
to keep the token that writes away from merge requests.

## Data that crosses a boundary

| Data | From | To | Condition |
| --- | --- | --- | --- |
| Token | Environment | GitLab | In a header, to the address of the run only |
| Value of a secret | Environment | GitLab | In the body of a write, during `apply` |
| Settings of groups and projects | GitLab | Memory, output, saved plan | Escaped and concealed |
| Usernames and access levels | GitLab, policy | Output, saved plan | When the policy declares members, or people in a protection |
| Diagnostics | Kitsuform | Standard error | Concealed |

Nothing else is contacted. Kitsuform sends no usage data, and does not look for a
newer version.

## Personal data

A plan can contain usernames, their access level and the date when it ends. The ids
of people that protections name are kept in a saved plan too. These files have no
retention of their own: who saves a plan, or keeps a job artifact, decides how long
it lives and who reads it.

## Controls at each boundary

| Boundary | Control |
| --- | --- |
| Policy to process | Exact shape, one directory, limits of size and number, refusal of tokens |
| Process to GitLab | HTTPS, no redirect, next pages only on the same origin, encoded paths |
| GitLab to process | Answers are checked before they are used, and unknown entries are not sent back |
| Process to output | Control and invisible characters are escaped, and secrets are concealed |
| Saved plan to process | Schema, bindings and comparison |

## Evidence

- [`src/gitlab/client.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/gitlab/client.ts), [`src/gitlab/address.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/gitlab/address.ts), [`src/report/conceal.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/report/conceal.ts), [`src/report/format.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/report/format.ts)
- [`client.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/client.test.ts): "does not send the token to a next page elsewhere"
- [`cli.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/cli.test.ts): "a policy for another host makes no request"
- [`cli.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/cli.test.ts): "hostile names are escaped in text and the token is redacted"
- [`safety.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safety.test.ts): "a name that would change the address is refused, and nothing is sent"
