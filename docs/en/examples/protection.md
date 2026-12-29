---
title: Branches, tags and labels
description: Protected branches, protected tags and labels for every project.
---

*Available since 0.2.0.*

## Configuration

```yaml title="kitsuform.yml" file="_examples/protection/kitsuform.yml"
version: 1
groups:
  example-group:
    defaults:
      protected_branches:
        - name: main
          push: no one
          merge: maintainers
          allow_force_push: false
        - name: release/*
          push: maintainers
          merge: maintainers
      protected_tags:
        - name: v*
          create: maintainers
      labels:
        - name: defect
          color: "#d9534f"
          description: Something is broken
          renamed_from: bug
        - name: feature
          color: "#428bca"
        - name: obsolete
          state: absent
```

## Before you apply

- `bug` is renamed to `defect` and stays on its issues and merge requests.
- `obsolete` is deleted. That is `destructive`: GitLab removes it from issues and
  merge requests. `apply` asks you to type the path of the group.
- Lowering who may push or merge is safe. Raising it is marked `sensitive`.
