---
title: "ADR-009: GraphQL only to change a branch rule in place"
description: Why Kitsuform uses the REST API for everything except one mutation on protected branches.
---

| Attribute | Value |
| --- | --- |
| Status | In force in `1.0.0` |
| First version that shows it | `0.2.0`, released 2026-12-25 ([changelog](https://github.com/hector-ae21/kitsuform/blob/v1.x/CHANGELOG.md)) |
| Reason | Stated in the documentation of how changes are applied |

## Context

On every edition, the REST API can create and delete a protected branch, but changing its
role by removing and creating it leaves the branch without protection for a moment.

## Decision

A rule with one role for each side is changed with one GraphQL mutation. Everything else
uses REST, including the lists of roles, users and groups that GitLab Premium accepts.
When GraphQL is not available, the change is blocked with `unavailable.graphql`.

## Consequences

- A branch is never without its protection.
- There are two APIs to follow, but only one mutation of the second one.
- The query that finds the id of a rule is a `POST` that writes nothing. Only `apply`
  sends it, so the other commands still send only `GET`.
- Entries that the policy does not mention, such as deploy keys, are sent back.

## Evidence

- [`src/resources/protected-branches/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/protected-branches/adapter.ts), [How changes are applied](../../reference/apply-behavior.md)
- [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts): "branch rules change in place, keeping deploy keys and force push"
- [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts): "without GraphQL a change is blocked, and a refused mutation fails"
