---
title: Labels
description: Keys of the labels of a project, renaming and colors.
---

*Available since 0.2.0.*

`labels` is a list, written in `defaults`, in a type or in a project. A later
layer replaces the whole list, and `null` removes it. What the list does not name
is left as it is.

```yaml
defaults:
  labels:
    - name: defect
      color: "#d9534f"
      description: Something is broken
      renamed_from: bug
```

Only labels of the project are managed. One that a group above already has is
reported as blocked: change it in the group. `renamed_from` renames a label,
keeping it on its issues and merge requests. Colors are compared after turning
names and short forms into `#rrggbb`. Deleting a label is `destructive`.

<!-- keys:labels:start -->
| Key | Values | Meaning |
| --- | --- | --- |
| `name` | text | Name, without commas. |
| `color` | text | `#RGB`, `#RRGGBB` or a CSS color name. |
| `description` | text, at most 255 characters | Description. |
| `renamed_from` | text | The former name, to rename that label instead of creating one. |
| `state` | `present`, `absent` | `absent` removes it. Default `present`. |
<!-- keys:labels:end -->
