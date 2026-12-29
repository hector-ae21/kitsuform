---
title: "ADR-005: Bind a saved plan and compare it with a fresh one"
description: Why a saved plan is valid for one policy, version, instance, user and time, and only while GitLab gives the same plan.
---

| Attribute | Value |
| --- | --- |
| Status | In force in `1.0.0` |
| First version that shows it | `0.2.0`, released 2026-12-25 ([changelog](https://github.com/hector-ae21/kitsuform/blob/v1.x/CHANGELOG.md)) |
| Reason | Stated in the README: it applies exactly what was reviewed |

## Context

A plan is reviewed at one moment and applied at another. Between them the policy, the
instance or the state of GitLab can change, and the file itself can be edited.

## Decision

The file keeps the version, the address, the user, the digest of the policy, the
selection and an expiry. `apply --plan` checks them, plans again and compares every
change and blocked difference. If anything differs, nothing is applied. What is written
is the fresh plan, never the file.

## Consequences

- The reviewer approves changes, and exactly those are made.
- The file does not have to be trusted, signed or encrypted. It has to be kept private.
- A change of something unrelated in the same selection makes the plan stale. Narrow
  selections last longer.
- The same user has to make and apply the plan, so a plan made with a token that only
  reads cannot be applied with the token of another user.
- After an update of Kitsuform, saved plans have to be made again.

## Evidence

- [`src/plan/saved.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/saved.ts), [How changes are applied](../../reference/apply-behavior.md)
- [`saved-plan.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/saved-plan.test.ts): "a saved plan is refused as a whole when anything differs"
- [`safety.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safety.test.ts): "a saved plan is refused when what is blocked differs"
- [`safeguards.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safeguards.test.ts): "a saved plan is refused when a name now belongs to another id"
