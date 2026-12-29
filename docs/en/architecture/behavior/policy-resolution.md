---
title: Policy resolution
description: How the layers of a policy become the values of one project or group, and what null, lists and names do.
---

![Activity diagram: a group takes its own layer, a project starts from the defaults, its type and its entry, before settings, members and lists are merged](../../../_assets/diagrams/policy-resolution.svg)

[Open the PlantUML source](../../../_assets/diagrams/sources/policy-resolution.puml)

## Layers of a project

| Order | Layer | Applies to |
| --- | --- | --- |
| 1 | `defaults` | Every project of the declared group, subgroups included |
| 2 | `types.<type>` | The projects whose entry names that type |
| 3 | `projects.<path>` | That project |

A later layer wins. A project gets a type only when its own entry says so.

## Layers of a group

There is one. The values written directly under a group are those of that group, and
the values under `subgroups.<path>` are those of that subgroup. A subgroup does not
inherit from the policy of the group above it, although GitLab can apply some
settings downwards by itself.

## How values combine

| Kind | A later layer |
| --- | --- |
| Setting | Replaces that key only |
| `members`, `shared_with` | Adds or replaces by name, without regard to upper or lower case |
| Any other list, such as `labels` | Replaces the whole list |
| `null` | Removes what earlier layers gave, so that it is not managed |

`null` means not managed. It does not mean empty or off.

## Origin

Each value keeps the keys that lead to it. [`inspect config`](../requirements/use-cases/inspect-configuration.md)
uses them to show the layer, the file and the line.

## Evidence

- [`src/config/resolve.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/resolve.ts), [`src/config/merge.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/merge.ts)
- [`edges.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/edges.test.ts): "a later layer replaces a list, and null removes it"
- [`groups.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/groups.test.ts): "layers remove members and shares by name, and a whole map with null"
- [`groups.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/groups.test.ts): "inspect config says what applies and where it is written"
