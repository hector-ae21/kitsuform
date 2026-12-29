---
title: "ADR-004: The policy never chooses the host"
description: Why the address of GitLab comes from the command line or the environment, and the policy can only confirm it.
---

| Attribute | Value |
| --- | --- |
| Status | In force in `1.0.0` |
| First version that shows it | `0.1.0`, released 2026-12-25 ([changelog](https://github.com/hector-ae21/kitsuform/blob/v1.x/CHANGELOG.md)) |
| Reason | Stated in the security policy and the threat model |

## Context

The token goes to the address of the run. The policy is changed in merge requests, often
by more people than those who hold the token. If the policy could set the address, one
line would send the token to another server.

## Decision

The address comes from `--host`, `KITSUFORM_HOST`, `CI_SERVER_URL` or the default
`https://gitlab.com`, in this order. The key `host` of a policy, or of a file that it
imports, is only compared with it. A difference ends the run before any request.

## Consequences

- A change of the policy cannot redirect the token.
- A policy can say which instance it is for, and a run against another one is refused.
- Outside GitLab CI/CD, another instance than gitlab.com needs an option or a variable.
- One run is about one instance.

## Evidence

- [`src/gitlab/address.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/gitlab/address.ts), [`.github/SECURITY.md`](https://github.com/hector-ae21/kitsuform/blob/v1.x/.github/SECURITY.md)
- [`cli.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/cli.test.ts): "the address comes from --host, then the variables, never the file"
- [`cli.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/cli.test.ts): "a policy for another host makes no request"
