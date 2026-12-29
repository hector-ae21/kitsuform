---
title: Apply the first change
description: Apply a plan after reading it, and check the outcome of every change.
---

*Available since 0.2.0.*

`apply` needs a token with the `api` scope.

```console
kitsuform apply
```

1. It builds the same plan as `plan` and shows it.
2. It asks. The default answer is no.
3. It reads each family again just before writing it.
4. It writes, reads back and compares each value.

Every change ends as `applied`, `failed` or `blocked`. Nothing is rolled back. If
something is left, run `plan` to see it and `apply` to continue.

To review a plan now and apply exactly that one later, save it:

```console
kitsuform plan --out plan.json
kitsuform apply --plan plan.json
```

A saved plan is valid for 60 minutes by default.

Destructive changes need one more step: type the path of their group when asked,
or pass `--allow-destructive`.

Run `kitsuform plan` again. An exit code of `0` means GitLab matches the policy.
