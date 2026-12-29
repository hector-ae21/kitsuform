---
title: Domain model
description: The concepts of Kitsuform, from the loaded policy to the outcome of a change, and the invariants that hold for them.
---

The model has two halves. The first says what is wanted. The second says what
differs, and how it ended.

## What is wanted

![Class diagram where a loaded configuration contains groups, each with subgroups, projects and layers, which are resolved into the policy of one target](../../../_assets/diagrams/domain-model.svg)

[Open the PlantUML source](../../../_assets/diagrams/sources/domain-model.puml)

| Concept | Meaning |
| --- | --- |
| `LoadedConfig` | The merged files, with their digests |
| `GroupConfig` | One declared group, with its audit rules, exclusions, layers, subgroups and projects |
| `PolicyLayer` | Values written in one place |
| `ResolvedPolicy` | What applies to one target, and the origin of each value |
| `Target` | One group or project, with its resolved policy and the bounds of its visibility |

## What differs

![Class diagram where a built plan contains groups and targets, each with planned changes and blocked differences, and where each change ends in one outcome](../../../_assets/diagrams/change-model.svg)

[Open the PlantUML source](../../../_assets/diagrams/sources/change-model.puml)

| Concept | Meaning |
| --- | --- |
| `Change` | What is shown and saved: action, key, before, after and risk |
| `Planned` | A change with what its adapter needs to make it, and the conditions of its order |
| `Blocked` | What was asked for and cannot be applied |
| `BuiltPlan` | The plan in memory |
| `SavedPlan` | What a file keeps of it, with its bindings |
| `Outcome` | How a change or a blocked difference ended |

`Planned` never holds the value of a secret. The types are in [`src/types`](https://github.com/hector-ae21/kitsuform/tree/v1.x/src/types).

## Invariants

- A difference gives one `Change` or one `Blocked`, never none.
- Each `Change` and each `Blocked` ends in exactly one `Outcome` when it is applied.
- A target that cannot be read gives an error. It is not an empty plan.
- What is observed is a value, unavailable or unreadable. None of the last two means
  that there is no value.
- `destructive` is a property of the change, decided by its adapter. The
  confirmation only reads it.

## Risk

| Risk | Examples |
| --- | --- |
| `normal` | Another merge method, a new label |
| `sensitive` | A wider visibility, removing a protection, the first token of a webhook |
| `destructive` | Deleting a label, writing over a variable, removing a member, no longer keeping the latest artifacts |

Each reference page of the [policy](../../reference/index.md) gives the risk of its
own keys.
