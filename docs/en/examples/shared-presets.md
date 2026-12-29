---
title: Shared presets
description: Keep common rules in one file and import it.
---

A preset is a policy file. It is merged before the file that imports it, so the importing file wins.

## Configuration

```yaml title="kitsuform.yml" file="_examples/shared-presets/kitsuform.yml"
version: 1
imports: [presets/base.yml]
groups:
  example-group:
    defaults:
      features:
        wiki: enabled
  example-labs:
    defaults:
      merge:
        squash: always
```

```yaml title="presets/base.yml" file="_examples/shared-presets/presets/base.yml"
version: 1
groups:
  example-group:
    defaults:
      features:
        wiki: disabled
      merge:
        pipelines_must_succeed: true
  example-labs:
    defaults:
      features:
        wiki: disabled
```

## Result

`example-group` keeps the wiki enabled and requires a successful pipeline.
`example-labs` disables the wiki and always squashes. Imports must stay inside the
directory of the entry file.
