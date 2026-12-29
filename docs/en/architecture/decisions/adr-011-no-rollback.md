---
title: "ADR-011: No rollback"
description: Why an apply that fails keeps what it already changed and says what is left.
---

| Attribute | Value |
| --- | --- |
| Status | In force in `1.0.0` |
| First version that shows it | `0.2.0`, released 2026-12-25 ([changelog](https://github.com/hector-ae21/kitsuform/blob/v1.x/CHANGELOG.md)) |
| Reason | Stated in the documentation of how changes are applied |

## Context

GitLab has no transaction over several requests. Undoing is another series of writes,
which can fail too, and which can overwrite what somebody did in between.

## Decision

Nothing is rolled back. One failure does not stop the run, and every change ends as
`applied`, `failed` or `blocked`. The way forward is another plan.

## Consequences

- After a failure the state is known, and lies between the old and the new one.
- The order of the writes has to make each intermediate state safe.
- To return to an earlier state, apply the earlier policy. What was removed or written
  over is only restored if the policy describes it.
- Two replacements repair themselves, because GitLab cannot edit the resource: a shared
  group that could not be made again is put back, and a tag rule stays locked.

## Evidence

- [How changes are applied](../../reference/apply-behavior.md), [`src/apply/group.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/apply/group.ts)
- [`groups.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/groups.test.ts): "a share is made again to change it, and put back when that fails"
- [`edges.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/edges.test.ts): "a family that fails half way settles by reading again"
