---
title: "ADR-008: One adapter for each family"
description: Why every kind of resource implements the same four operations, and one registry gives their order.
---

| Attribute | Value |
| --- | --- |
| Status | In force in `1.0.0` |
| First version that shows it | `0.2.0`, released 2026-12-25 ([changelog](https://github.com/hector-ae21/kitsuform/blob/v1.x/CHANGELOG.md)) |
| Reason | Stated in the source comments |

## Context

Settings, protections, members and secrets have different endpoints and different
traps. What has to happen around a write is the same for all: check, order, write, read
back and report.

## Decision

Each family is one adapter that reads, plans, applies and verifies. The code that applies
knows only this contract and the conditions that a change carries. The registry lists
the families in the order they are written.

## Consequences

- The rules of safety are written once and hold for every family.
- A new family is an adapter and a line in the registry.
- A dependency between families is data of a change, such as "after the protected
  branches", and not a special case of the order.
- An adapter can be tested against the local server without the others.

## Evidence

- [`src/types/resources.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/types/resources.ts), [`src/resources/registry.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/registry.ts), [`src/apply/group.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/apply/group.ts)
- [`families.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/families.test.ts): "a deploy key and the branch rule that names it are made in one run"
