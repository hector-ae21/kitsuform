---
title: Running in CI
description: How Kitsuform separates the plan of a merge request from the apply of the default branch in GitLab CI/CD.
---

![Component diagram with a plan job in the merge request that only reads, an apply job on the default branch and an unattended apply on a schedule](../../../_assets/diagrams/ci-pipelines.svg)

[Open the PlantUML source](../../../_assets/diagrams/sources/ci-pipelines.puml)

The first job comes with Kitsuform. The other two are examples of the
[guide](../../guides/run-in-ci.md), and each project writes its own.

## Three jobs, two tokens

| Job | Runs | Token | Writes |
| --- | --- | --- | --- |
| `kitsuform-plan` | Merge requests and the default branch | `read_api` | No |
| Apply | Default branch, started by hand | `api`, protected | Yes |
| Scheduled apply | A schedule of the default branch | `api`, protected | Yes |

A job of a merge request runs what the branch says. That is why it gets neither the
token that writes nor the secrets of the policy.

## What the component does

1. It installs the package in a directory of its own, without the variables of the
   job and without install scripts.
2. It runs `plan --allow-missing-values --format json`.
3. It keeps `kitsuform-plan.json` as an artifact for one week, for those with the
   Developer role or higher.
4. With `KITSUFORM_COMMENT_TOKEN`, it writes one comment in the merge request, and
   updates it later. This token is removed from the environment of the plan.
5. It fails when the exit code is `2` or more.

## Exit codes in a job

| Exit of `plan` | Result of `kitsuform-plan` |
| --- | --- |
| `0`, `1` | It passes. Pending changes are what a merge request is for. |
| `2`, `3`, `4`, `5` | It fails |

A job that runs `kitsuform plan` by itself fails with `1` too.

## Without a terminal

A job cannot answer a question. `apply` writes nothing there without `--yes`, and a
group with destructive changes is refused without `--allow-destructive`. So a
scheduled apply does not delete a label or write over a secret unless its command
says so.

## Evidence

- [`templates/plan.yml`](https://github.com/hector-ae21/kitsuform/blob/v1.x/templates/plan.yml)
- [`template.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/template.test.ts): "the job installs without the variables of the job and prints no plan"
- [`template.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/template.test.ts): "the comment fences what it shows and escapes what cannot be seen"
- [`edges.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/edges.test.ts): "questions are only asked at a terminal"
