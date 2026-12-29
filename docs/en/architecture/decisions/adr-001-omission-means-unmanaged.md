---
title: "ADR-001: Omission means unmanaged"
description: Why a setting that the policy does not mention is left alone instead of being reset.
---

| Attribute | Value |
| --- | --- |
| Status | In force in `1.0.0` |
| First version that shows it | `0.1.0`, released 2026-12-25 ([changelog](https://github.com/hector-ae21/kitsuform/blob/v1.x/CHANGELOG.md)) |
| Reason | Stated in the documentation of the policy |

## Context

A tool that compares a file with GitLab has to give a meaning to what the file does
not say. If silence means "off", a forgotten line changes a setting, and a policy has
to describe everything before it can be used.

## Decision

What the policy does not declare is neither compared nor changed. `null` removes a
value that an earlier layer gave, and leaves the setting unmanaged again. Removing
something needs a word of its own: `state: absent` for a rule or a label, and
`exact` for the people and groups that are not listed.

## Consequences

- A policy can be adopted one setting at a time.
- Deleting a line stops managing a setting. It does not undo it.
- The list of settings that a plan compares is that of the policy, so a plan without
  changes says nothing about the others.
- Where GitLab replaces a whole rule, Kitsuform has to send back what it holds and the
  policy does not mention, or block the change.

## Evidence

- [Policy file](../../reference/policy-file.md)
- [`shape.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/shape.test.ts): "every key is compared when equal, different and absent"
- [`edges.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/edges.test.ts): "a later layer replaces a list, and null removes it"
