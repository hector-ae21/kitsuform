---
title: Minimal policy
description: The smallest useful Kitsuform policy.
---

This policy manages one setting in every project of the group. Everything else is not managed.

## Configuration

```yaml title="kitsuform.yml" file="_examples/minimal/kitsuform.yml"
version: 1
groups:
  example-group:
    defaults:
      features:
        wiki: disabled
```

## Adapt and review

1. Replace `example-group` with the full path of your group.
2. Run `kitsuform config validate`, then `kitsuform plan`.
3. Projects that already have the wiki disabled produce no change.
