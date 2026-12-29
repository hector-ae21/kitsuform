---
title: "ADR-015: Compare each version with the recorded contract"
description: Why what 1.0 published is kept in files, and a test compares every change with them.
---

| Attribute | Value |
| --- | --- |
| Status | In force in `1.0.0` |
| First version that shows it | `1.0.0`, released 2026-12-26 ([changelog](https://github.com/hector-ae21/kitsuform/blob/v1.x/CHANGELOG.md)) |
| Reason | Stated in the documentation of compatibility |

## Context

Scripts depend on options, exit codes, codes and fields. A list of promises in a
document does not notice the change that breaks one.

## Decision

The schemas, commands, codes, exit codes, exports, component inputs, a policy and a saved
plan of `1.0` are recorded as files. A test compares the present ones with them. A removal
or a narrowing fails, and an addition passes.

## Consequences

- A break is found in the pull request that makes it.
- An addition has to be recorded on purpose, to be kept by later versions.
- Text for people is not part of the contract, so scripts have to use the JSON output and
  the codes.

## Evidence

- [Compatibility](../../releases/compatibility.md), [`test/fixtures/contract/1.0`](https://github.com/hector-ae21/kitsuform/tree/v1.x/test/fixtures/contract/1.0)
- [`contract.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/contract.test.ts): "a removal or an incompatible change fails, and an addition passes"
- [`contract.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/contract.test.ts): "its saved plan is still read"
