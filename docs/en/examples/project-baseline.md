---
title: Project baseline
description: Defaults, project types, per-project values and audit rules.
---

Defaults apply to every project. A type adds or removes settings, and a project entry has the last word.

## Configuration

```yaml title="kitsuform.yml" file="_examples/project-baseline/kitsuform.yml"
version: 1
groups:
  example-group:
    audit:
      require_description: true
      require_topics: true
      require_type: true
      max_topics: 8
    exclude: [sandbox/**]
    defaults:
      general:
        visibility: private
      features:
        wiki: disabled
        snippets: disabled
      merge:
        method: ff
        squash: default_on
        delete_source_branch: true
        pipelines_must_succeed: true
        threads_must_be_resolved: true
    types:
      service:
        ci:
          timeout: 3600
          auto_cancel_pending_pipelines: true
      documentation:
        features:
          wiki: enabled
        merge:
          pipelines_must_succeed: null
    projects:
      platform/api:
        type: service
      platform/handbook:
        type: documentation
      platform/experiment:
        manage: false
```

## What it does

- `documentation` projects keep the wiki and do not require a successful pipeline:
  `null` stops managing that setting.
- `platform/experiment` is left alone.
- `kitsuform audit` reports projects without a description, topics or type, or
  with more than eight topics.

Every project under `projects` must exist in the group. Replace the paths with
your own.
