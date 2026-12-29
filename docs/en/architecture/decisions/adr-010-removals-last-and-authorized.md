---
title: "ADR-010: Removals go last, and losses need their own yes"
description: Why a removal waits for the rest of its family, and why --yes does not cover destructive changes.
---

| Attribute | Value |
| --- | --- |
| Status | In force in `1.0.0` |
| First version that shows it | `0.2.0`, released 2026-12-25 ([changelog](https://github.com/hector-ae21/kitsuform/blob/v1.x/CHANGELOG.md)) |
| Reason | Stated in the documentation of how changes are applied |

## Context

Replacing one entry by another is an addition and a removal. If the addition fails and
the removal does not, access or a protection is lost. Some losses also cannot be
repaired from GitLab, such as the former value of a variable.

## Decision

Within a family, removals are made only when every other change was applied. Each change
has a risk, and one that loses what GitLab does not keep is `destructive`. A group with
one is applied only with `--allow-destructive`, or when its path is typed. Otherwise none
of that group is applied.

## Consequences

- A replacement that fails half way leaves both entries, not none.
- An unattended apply with `--yes` cannot delete by surprise.
- One destructive change holds back the harmless changes of its group too, until it is
  authorized.
- `--allow-destructive` covers all the groups of the run. Use `--group` to narrow it.

## Evidence

- [`src/cli/confirm.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/cli/confirm.ts), [`src/apply/group.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/apply/group.ts)
- [`safety.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safety.test.ts): "a removal waits until everything else of its family was applied"
- [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts): "a destructive change needs more than --yes"
- [`groups.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/groups.test.ts): "an owner is added before the former one leaves"
