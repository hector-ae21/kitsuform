---
title: Write the first policy
description: Start a Kitsuform policy from what a group has now, or write a small one by hand.
---

The policy is a file named `kitsuform.yml`. Choose one of two ways.

## From what the group has now

*Available since 0.3.0.*

```console
kitsuform init --group my-company --out kitsuform.yml
```

`init` reads the group, its subgroups and its projects, and writes a policy whose
plan is empty. It never writes members, variables, webhooks or deploy keys. It
never overwrites a file. See [adopt an existing group](../guides/adopt-a-group.md).

## By hand

Use the full path of your group instead of `my-company`.

```yaml title="kitsuform.yml"
version: 1
groups:
  my-company:
    audit:
      require_description: true
    exclude: [sandbox/**]
    defaults:
      merge:
        method: ff
        pipelines_must_succeed: true
        delete_source_branch: true
      features:
        wiki: disabled
```

Check the file. This needs no token and contacts nothing.

```console
kitsuform config validate
```

All problems are listed at once, with file and line. The
[policy file reference](../reference/policy-file.md) has every key.

Next, [run the first plan](first-plan.md).
