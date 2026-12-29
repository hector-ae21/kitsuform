---
title: Vision
description: The problem Kitsuform solves, its features, what it leaves out and the constraints it works under.
---

## Problem

| Element | Statement |
| --- | --- |
| The problem | The settings of GitLab groups and projects are changed one by one, by hand, and drift apart. |
| It affects | Whoever answers for the configuration of many projects. |
| Its impact | Nobody can say in one place what a project should look like, or what differs from it. |
| A solution would | Keep the intended state in a reviewed file, show every difference and change only what was approved. |

## Position

Kitsuform is a command line tool and a small library for GitLab. It compares a
YAML policy with the groups and projects of an instance. It runs, answers and
ends: it has no server, no database and no background process.

## Features

| Feature | Statement | Use cases |
| --- | --- | --- |
| F-01 Declared state | One policy covers groups, subgroups and projects, with defaults, types and single projects | [UC-01](use-cases/validate-configuration.md), [UC-02](use-cases/inspect-configuration.md) |
| F-02 Start from what exists | `init` writes the policy that asks for what a group holds now | [UC-04](use-cases/init-configuration.md) |
| F-03 Complete preview | A plan lists the changes, what cannot be applied and what could not be read | [UC-06](use-cases/plan-changes.md) |
| F-04 Reviewed execution | A plan can be saved, and applied only if GitLab still gives the same plan | [UC-07](use-cases/save-plan.md), [UC-09](use-cases/apply-saved-plan.md) |
| F-05 Verified writes | Each write is read back, and each change ends in one outcome | [UC-08](use-cases/apply-plan.md) |
| F-06 Secrets outside the file | The policy names environment variables, never values | [UC-06](use-cases/plan-changes.md), [UC-08](use-cases/apply-plan.md) |
| F-07 Audit | A report of projects without a description, topics or type | [UC-05](use-cases/audit-projects.md) |
| F-08 Machine-readable results | One JSON document with a published schema, documented codes and exit codes | All but UC-04 |

## What can be managed

| Target | Families |
| --- | --- |
| Group and subgroup | Settings, CI/CD variables, webhooks, members, shared groups |
| Project | Settings, deploy keys, protected branches, protected tags, labels, CI/CD variables, webhooks, members, shared groups, push rules, approval settings, approval rules, protected environments |

The list is the one of [`src/resources/registry.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/registry.ts).

## What is left out

- Kitsuform does not create, delete, move or rename groups and projects.
- It does not decide the type of a project. The policy writes it.
- It does not watch GitLab. Drift is corrected when a run is started, for example
  [on a schedule](../../guides/correct-drift.md).
- It does not undo a change. See
  [ADR-011](../decisions/adr-011-no-rollback.md).
- It does not look for secrets in repositories, pipelines or job logs.
- The library loads a policy and plans. It exports no function that writes.

## Constraints

| Constraint | Source |
| --- | --- |
| Node.js 24 or newer for the npm package; the executables and the image include it | [`package.json`](https://github.com/hector-ae21/kitsuform/blob/v1.x/package.json), [`bin/kitsuform.js`](https://github.com/hector-ae21/kitsuform/blob/v1.x/bin/kitsuform.js) |
| GitLab 18.0.0 or newer; an older one gives a warning | [`src/gitlab/minimum-version.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/gitlab/minimum-version.ts) |
| HTTPS, or HTTP on the local machine only | [`src/gitlab/address.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/gitlab/address.ts) |
| A token with `read_api` to read and `api` to apply | [`src/plan/session.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/session.ts) |
| One runtime dependency, the YAML parser | [`package.json`](https://github.com/hector-ae21/kitsuform/blob/v1.x/package.json) |
