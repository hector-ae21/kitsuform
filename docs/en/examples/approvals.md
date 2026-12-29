---
title: Approvals and environments
description: Push rules, approval rules, protected environments and users in protected branches.
---

*Available since 0.5.0.* It needs GitLab Premium. These families were tried on
GitLab EE 19.7 without a license and against a local stand-in for the Premium
endpoints, not on Premium.

## Configuration

```yaml title="kitsuform.yml" file="_examples/approvals/kitsuform.yml"
version: 1
groups:
  example-group:
    defaults:
      push_rules:
        prevent_secrets: true
        member_check: true
        max_file_size: 50
      approvals:
        reset_on_push: true
        author_approval: false
        committer_approval: false
        overrides_per_merge_request: false
      protected_branches:
        - name: main
          push: no one
          merge: [{ level: maintainers }, { user: alex }]
      protected_tags:
        - name: v*
          create: [{ user: alex }]
      approval_rules:
        - name: Security
          required: 2
          users: [alex]
          groups: [example-security/reviewers]
          branches: [main]
        - name: Anyone
          any: true
          required: 1
      shared_with:
        example-release/managers: developer
      protected_environments:
        - name: production
          deploy: [{ level: maintainers }, { user: alex }]
          approvals: [{ group: example-release/managers, required: 1 }]
```

## Before you apply

- The user must be a member of each project, and the security group must be above
  it or invited to it.
- The release group is invited to the project by `shared_with`. A group of a rule
  or environment must already be invited, so a share made in this run is only seen
  by the next one.
- Run `kitsuform plan` and read every blocked entry.
