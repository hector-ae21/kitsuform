---
title: "ADR-013: Prove the scope before sending the value"
description: Why a new scoped variable of a group is created with a placeholder before it gets its value.
---

| Attribute | Value |
| --- | --- |
| Status | In force in `1.0.0` |
| First version that shows it | `1.0.0`, released 2026-12-26 ([changelog](https://github.com/hector-ae21/kitsuform/blob/v1.x/CHANGELOG.md)) |
| Reason | Stated in the changelog |

## Context

On an Enterprise Edition without a Premium license, GitLab accepts a group variable with
an environment scope and stores it for every environment. In `0.4.0` and `0.5.0` the
value was in that request, so it reached jobs that should not see it. Reading back
noticed it too late.

## Decision

Where GitLab says that it has no license, or refuses the webhooks of the group, the
creation is blocked. In every other case that is not Community Edition, the variable is
created with a random placeholder. The value is sent only after GitLab shows the scope
that was asked for. Otherwise the placeholder is deleted.

## Consequences

- A value is never stored with a wider scope than the policy gives it by its creation.
- Creating such a variable takes more requests.
- A run that is killed in between leaves a placeholder.
- For this case, a verification after the write is not enough: it is made before the
  secret is sent.

## Evidence

- [`CHANGELOG.md`](https://github.com/hector-ae21/kitsuform/blob/v1.x/CHANGELOG.md), [`src/resources/variables/scoped-create.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/variables/scoped-create.ts)
- [`scoped-variable.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/scoped-variable.test.ts): "a dropped scope is noticed before the value is sent"
- [`scoped-variable.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/scoped-variable.test.ts): "after a creation without an answer the value is not sent"
