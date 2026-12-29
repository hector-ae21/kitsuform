---
title: "ADR-003: Block what cannot be applied or proven"
description: Why a difference that is not safe to apply is reported as blocked instead of being tried or left out.
---

| Attribute | Value |
| --- | --- |
| Status | In force in `1.0.0` |
| First version that shows it | `0.1.0`, released 2026-12-25 ([changelog](https://github.com/hector-ae21/kitsuform/blob/v1.x/CHANGELOG.md)) |
| Reason | Stated in the README: a complete preview |

## Context

GitLab can leave out a setting that the token may not see, accept a request that it
does not carry out, or describe an entry in a way that Kitsuform does not know. Each
one could be guessed, and a wrong guess removes a protection.

## Decision

What is observed is a value, unavailable or unreadable, and the last two never count as
a value. A difference that cannot be applied safely is `blocked`, with a code and a
reason, and the run ends with `4`. An entry of an unknown kind is not sent back.

## Consequences

- A plan can be trusted to be complete, also about what it cannot do.
- One blocked setting does not stop the others.
- A token with a low role gives many blocked settings instead of a short plan that looks
  right.
- Some changes that GitLab would accept have to be made by hand.

## Evidence

- [`README.md`](https://github.com/hector-ae21/kitsuform/blob/v1.x/README.md), [`src/types/resources.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/types/resources.ts), [`src/resources/grants.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/grants.ts)
- [`edges.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/edges.test.ts): "an access entry of an unknown kind is not sent back"
- [`premium-safety.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/premium-safety.test.ts): "approval settings that GitLab does not return are unreadable, not unset"
- [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts): "a branch rule that cannot be rewritten safely is left alone"
