---
title: "ADR-007: Name secrets by their environment variable"
description: Why a policy holds the name of the variable that has a secret, and never the secret.
---

| Attribute | Value |
| --- | --- |
| Status | In force in `1.0.0` |
| First version that shows it | `0.4.0`, released 2026-12-25 ([changelog](https://github.com/hector-ae21/kitsuform/blob/v1.x/CHANGELOG.md)) |
| Reason | Stated in the changelog and the documentation of secrets |

## Context

CI/CD variables and webhooks need values that must not be in a repository. Without the
value, a plan cannot tell whether GitLab holds the right one.

## Decision

The policy gives the name of an environment variable, in `value_from` or
`token_from`, and since 1.1.0 in `url_from` for the address of a webhook. The value
is read in memory and never shown; the value of a variable is compared by digest.
The variables of Kitsuform's own token cannot be named. A plan without the values
is possible, and says how many it did not compare.

## Consequences

- The policy can be read by everyone who may read the settings.
- The secrets are kept by the CI/CD system, which already protects them.
- Who writes the applied policy decides where each value goes, so the branch has to be
  protected.
- A plan of a merge request can run without any secret, with less to compare.
- An address from `url_from` is all that identifies its webhook, so a new value
  creates a new webhook and leaves the former one.

## Evidence

- [`src/config/secrets.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/secrets.ts), [Secrets](../../guides/secrets.md), [Threat model](../../security/threat-model.md)
- [`families.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/families.test.ts): "the file refuses what would put a secret in it, without repeating it"
- [`findings.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/findings.test.ts): "a plan without the secrets compares what it can and says how much it could not"
