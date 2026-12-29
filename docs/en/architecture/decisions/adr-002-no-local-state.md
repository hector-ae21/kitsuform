---
title: "ADR-002: No local state"
description: Why Kitsuform keeps no state file and compares the policy with GitLab in every run.
---

| Attribute | Value |
| --- | --- |
| Status | In force in `1.0.0` |
| First version that shows it | `0.1.0`, released 2026-12-25 ([changelog](https://github.com/hector-ae21/kitsuform/blob/v1.x/CHANGELOG.md)) |

## Context

Some tools remember what they created, to know later what they may delete. That memory
has to be stored, locked, protected and repaired when it no longer agrees with
reality.

## Decision

Each run reads GitLab and compares it with the policy. Nothing is remembered between
two runs. The one file that a run can leave for another is a saved plan, and that is
compared with a fresh plan before it is used.

## Consequences

- There is no state to lose, share or repair, and a run can start on any machine.
- A run that stops in the middle is continued by another `apply`.
- Kitsuform cannot know that it created something. To have a rule removed, the policy
  says `absent`.
- A temporary tag rule is recognized by its form, so a rule in that exact form is taken
  for one of Kitsuform. See [ADR-014](adr-014-replace-tag-rules-under-a-lock.md).
- Every run reads everything it needs again.

## Evidence

- [`src/plan/build.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/build.ts), [`src/plan/saved.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/saved.ts)
- [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts): "a first apply makes every change, and the second plan is empty"
- [`bridge.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/bridge.test.ts): "only rules in the exact form, locked and not declared, are leftovers"
