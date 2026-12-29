---
title: State models
description: The states of a change and of a saved plan in Kitsuform, with what moves each one and where it ends.
---

Only two things have a life of their own: a change, inside a run, and a saved plan,
between two runs.

## A change

![State diagram of a change that is compared, planned, confirmed, rechecked and written, and ends as applied, failed or blocked](../../../_assets/diagrams/change-lifecycle.svg)

[Open the PlantUML source](../../../_assets/diagrams/sources/change-lifecycle.puml)

| State | Meaning |
| --- | --- |
| Compared | The target was read and the key compared |
| Planned | It differs, and can be applied |
| Blocked | It differs, and cannot |
| Confirmed | The operator agreed, twice if it is destructive |
| Rechecked | It is still the change that was shown |
| Written | The request was sent |
| `applied` | GitLab was read, and holds it |
| `failed` | GitLab refused it, or does not hold it |
| `blocked` | It was not attempted, or could not be |

The last three are outcomes and are final for the run. A `failed` change can be
planned again. Without a confirmation the code is `blocked.declined`, and nothing
was attempted.

Where GitLab never shows what was written, such as a hidden value, `applied` means
that the write was accepted and that the rest of the resource is as asked.

## A saved plan

![State diagram of a saved plan that is valid until it is applied, expires, no longer matches its policy, instance or user, or becomes stale](../../../_assets/diagrams/saved-plan-lifecycle.svg)

[Open the PlantUML source](../../../_assets/diagrams/sources/saved-plan-lifecycle.puml)

| State | Meaning | Code of `apply --plan` |
| --- | --- | --- |
| Valid | Every check would pass | None |
| Expired | Its time ended | `plan.expired` |
| Mismatched | Another version, policy, instance or user | `plan.mismatch` |
| Stale | GitLab no longer gives the same plan | `plan.stale` |
| Applied | It was used | None |

The states are not written in the file. Each `apply --plan` finds out which one
holds. That is also why a plan that was applied is normally stale: once its
changes are made, a fresh plan no longer has them. The exception is a plan that only
rotates secrets, because those writes are planned each time. A mismatch and a stale
plan can be
undone by going back to the policy, the user or the state it was made for.

## Evidence

- [`src/apply/group.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/apply/group.ts), [`src/plan/saved.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/saved.ts), [`src/exit.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/exit.ts)
- [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts): "nothing to change asks nothing, and text reports each outcome"
- [`saved-plan.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/saved-plan.test.ts): "a saved plan expires, and only a complete one is saved"
- [`contract.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/contract.test.ts): "every situation exits as it did in 1.0"
