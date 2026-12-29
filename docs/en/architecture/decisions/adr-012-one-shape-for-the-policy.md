---
title: "ADR-012: One shape for the loader, the schema and the documentation"
description: Why every key of a policy is listed in one file, and the rest is generated from it.
---

| Attribute | Value |
| --- | --- |
| Status | In force in `1.0.0` |
| First version that shows it | `0.1.0`, released 2026-12-25 ([changelog](https://github.com/hector-ae21/kitsuform/blob/v1.x/CHANGELOG.md)) |
| Reason | Stated in CONTRIBUTING.md |

## Context

The keys of a policy are needed by the code that checks it, by the JSON schema that an
editor uses and by the documentation. Three lists would drift apart.

## Decision

`src/config/shape.ts` is the only list. The loader checks against it, and the schema and
the tables of the documentation are generated from it. A check fails when a generated
file is not current.

## Consequences

- An unknown key can always be refused, because the list is complete.
- A new key reaches the editor and the documentation in the same change.
- What the shape cannot express, such as the relation between two keys, is checked
  apart when the policy is loaded.

## Evidence

- [`CONTRIBUTING.md`](https://github.com/hector-ae21/kitsuform/blob/v1.x/CONTRIBUTING.md), [`src/config/shape.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/shape.ts), [`scripts/generate.mjs`](https://github.com/hector-ae21/kitsuform/blob/v1.x/scripts/generate.mjs)
- [`shape.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/shape.test.ts): "the published schema accepts a policy with every key and refuses a typo"
