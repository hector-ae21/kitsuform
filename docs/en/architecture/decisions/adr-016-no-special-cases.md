---
title: "ADR-016: No special case for a company or a language"
description: Why Kitsuform has no rule of its own for one organization, platform or programming language.
---

| Attribute | Value |
| --- | --- |
| Status | In force in `1.0.0` |
| First version that shows it | `0.1.0`, released 2026-12-25 ([changelog](https://github.com/hector-ae21/kitsuform/blob/v1.x/CHANGELOG.md)) |
| Reason | Stated in CONTRIBUTING.md |

## Context

Conventions differ: which topics a project needs, which rules a library has, what a type
is called. A tool that knows some of them decides for everyone.

## Decision

The code never asks which company, platform or language a project belongs to. If a change
would need that, the policy is missing a way to say it. Types are names that the policy
defines.

## Consequences

- The same version works for any group, and all the conventions are in the policy.
- A type means only what the policy writes under it, and is not deduced from the content
  of a project.
- Whoever wants a baseline has to write it, or to import one. The
  [examples](../../examples/index.md) are a start.

## Evidence

- [`CONTRIBUTING.md`](https://github.com/hector-ae21/kitsuform/blob/v1.x/CONTRIBUTING.md), "The one rule about the code"
- [`src/config/resolve.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/resolve.ts)
