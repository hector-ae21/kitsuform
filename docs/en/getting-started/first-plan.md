---
title: Run the first plan
description: Compare GitLab with your policy and read the result. Planning only reads.
---

```console
kitsuform plan
```

`plan` reads every project of the declared groups and their subgroups. It changes
nothing.

The result has, for each group:

- **Changes**: something to create, update or delete, with the value now and the
  wanted value. Some are marked `sensitive` or `destructive`.
- **Blocked**: a difference that cannot be applied, with a code and a reason.
- **Not read**: a project that could not be read.
- **Skipped**: a project that is archived, marked for deletion or has
  `manage: false`.
- The number of projects left out by `exclude`.

The exit code is `0` when there is nothing to do and `1` when there are pending
changes. See [exit codes](../reference/exit-codes.md).

To limit a run, use `--group`, `--project` or `--type`.

`audit` reports the projects that miss the `audit` rules of their group. It also
only reads.

```console
kitsuform audit
```

Read [review a plan](../guides/review-a-plan.md) before you apply.

Next, [apply the first change](first-apply.md).
