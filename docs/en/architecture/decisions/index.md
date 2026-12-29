---
title: Architecture decisions
description: The decisions that shape Kitsuform 1.x, each with its consequences and the public evidence behind it.
nav: Decisions overview
---

Each record says what was decided, what follows from it, where it can be seen in the
code and the first version that shows it.

| Record | Decision | First seen in |
| --- | --- | --- |
| [ADR-001](adr-001-omission-means-unmanaged.md) | Omission means unmanaged | `0.1.0` |
| [ADR-002](adr-002-no-local-state.md) | No local state | `0.1.0` |
| [ADR-003](adr-003-block-what-cannot-be-proven.md) | Block what cannot be applied or proven | `0.1.0` |
| [ADR-004](adr-004-the-policy-never-chooses-the-host.md) | The policy never chooses the host | `0.1.0` |
| [ADR-005](adr-005-bind-a-saved-plan.md) | Bind a saved plan and compare it with a fresh one | `0.2.0` |
| [ADR-006](adr-006-read-again-and-read-back.md) | Read again before a write and read back after it | `0.2.0` |
| [ADR-007](adr-007-name-secrets-by-variable.md) | Name secrets by their environment variable | `0.4.0` |
| [ADR-008](adr-008-one-adapter-per-family.md) | One adapter for each family | `0.2.0` |
| [ADR-009](adr-009-graphql-for-branch-rules.md) | GraphQL only to change a branch rule in place | `0.2.0` |
| [ADR-010](adr-010-removals-last-and-authorized.md) | Removals go last, and losses need their own yes | `0.2.0` |
| [ADR-011](adr-011-no-rollback.md) | No rollback | `0.2.0` |
| [ADR-012](adr-012-one-shape-for-the-policy.md) | One shape for the loader, the schema and the documentation | `0.1.0` |
| [ADR-013](adr-013-prove-the-scope-first.md) | Prove the scope before sending the value | `1.0.0` |
| [ADR-014](adr-014-replace-tag-rules-under-a-lock.md) | Replace a tag rule under a temporary lock | `0.2.0` |
| [ADR-015](adr-015-compare-the-contract.md) | Compare each version with the recorded contract | `1.0.0` |
| [ADR-016](adr-016-no-special-cases.md) | No special case for a company or a language | `0.1.0` |

## Changing a decision

A decision that no longer holds gets a new record that names the one it replaces. The
old one stays, with its status changed.
