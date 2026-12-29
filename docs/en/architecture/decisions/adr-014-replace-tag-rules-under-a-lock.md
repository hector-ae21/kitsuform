---
title: "ADR-014: Replace a tag rule under a temporary lock"
description: Why changing a protected tag creates a stricter rule first and removes it last.
---

| Attribute | Value |
| --- | --- |
| Status | In force in `1.0.0` |
| First version that shows it | `0.2.0`, released 2026-12-25 ([changelog](https://github.com/hector-ae21/kitsuform/blob/v1.x/CHANGELOG.md)) |
| Reason | Stated in the documentation of how changes are applied |

## Context

GitLab cannot edit a protected tag. Deleting the rule and creating it again leaves a
moment in which anyone who may push can create the tag, and that is often what starts a
release.

## Decision

A temporary rule that covers the same tags and lets no one create them is made first.
The old rule is deleted, the new one is created, and the temporary one is deleted when
the new rule is as asked. Each step is read back before the next.

## Consequences

- At no step can somebody create a tag that neither the old nor the new rule allows.
- For a moment, nobody may be able to create a matching tag.
- A run that stops leaves the temporary rule. The next plan shows it, and the next apply
  removes it.
- Without a state file, the temporary rule is known by its form: two or more stars in a
  row, locked and not declared.
- A rule that lists several entries is not replaced in this way.

## Evidence

- [`src/resources/protected-tags/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/protected-tags/adapter.ts), [How changes are applied](../../reference/apply-behavior.md)
- [`bridge.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/bridge.test.ts): "a tag rule is replaced through a locked temporary rule"
- [`bridge.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/bridge.test.ts): "stopping after any request of the bridge leaves it guarded and recoverable"
- [`bridge.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/bridge.test.ts): "a tag rule with more than one level is not replaced"
