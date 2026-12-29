---
title: "ADR-006: Read again before a write and read back after it"
description: Why each family is planned again just before it is written, and compared again after.
---

| Attribute | Value |
| --- | --- |
| Status | In force in `1.0.0` |
| First version that shows it | `0.2.0`, released 2026-12-25 ([changelog](https://github.com/hector-ae21/kitsuform/blob/v1.x/CHANGELOG.md)) |
| Reason | Stated in the documentation of how changes are applied |

## Context

A question can stay open for a long time, and an apply of many projects takes a while.
GitLab also answers success to some requests that it does not carry out.

## Decision

Just before each family is written, it is read and planned again. A change that is no
longer the one that was shown is blocked with `conflict.changed`. After the write, the
family is read once more, and a change is `applied` only when GitLab holds it. When a
request has no clear answer, this reading decides, and the write is not sent again.

## Consequences

- An outcome says what GitLab holds, not what it answered.
- An apply sends more requests than it has changes.
- A short time remains between the check and the write. A change made in it is
  overwritten.
- What GitLab never shows cannot be verified.

## Evidence

- [`src/apply/group.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/apply/group.ts), [How changes are applied](../../reference/apply-behavior.md)
- [`safety.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safety.test.ts): "what changed while the question was open is not written"
- [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts): "a success GitLab did not carry out is a failure, for every kind of write"
- [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts): "an unknown answer is settled by reading again, and never sent twice"
