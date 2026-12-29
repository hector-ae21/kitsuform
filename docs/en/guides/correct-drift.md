---
title: Correct drift on a schedule
description: Run apply from a pipeline schedule so groups stay as the policy says.
---

*Available since 0.2.0.*

A pipeline schedule on the default branch keeps the groups as the policy says,
whoever changes them. It was run in real pipelines on a local GitLab 19.7, with Kitsuform 0.4.0.

1. Add the job below to `.gitlab-ci.yml`.
2. Declare `KITSUFORM_TOKEN` with `api` scope as a protected, masked variable,
   limited to the environment `governance`.
3. Create a pipeline schedule on the default branch.

```yaml title=".gitlab-ci.yml" file="_examples/ci/enforce.gitlab-ci.yml"
kitsuform-enforce:
  image: node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f
  environment: governance
  resource_group: governance
  rules:
    - if: $CI_PIPELINE_SOURCE == "schedule"
  script:
    - npm install --global --ignore-scripts @hector21/kitsuform@1.3.0
    - kitsuform apply --yes
```

Declare the [secrets of the policy](secrets.md) as protected variables too.

## Destructive changes

Without `--allow-destructive`, a group that has any destructive change is not
touched at all, and the job fails with exit code 4. That includes a variable whose
value somebody changed. Add the flag only if the schedule is meant to put such
things back.

## Read a failed job

Every change ends as `applied`, `failed` or `blocked`. A change that cannot be
applied keeps the job failing until you fix the policy or GitLab. See
[exit codes](../reference/exit-codes.md) and
[codes](../reference/codes.md).

To report drift without changing anything, run `kitsuform plan` instead. It exits
with 1 when there are pending changes.
