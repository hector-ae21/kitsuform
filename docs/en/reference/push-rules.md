---
title: Push rules
description: Every key of push_rules and how they are compared.
---

*Available since 0.5.0.*

> [!WARNING]
> **GitLab Premium, not tried on Premium**
>
> These features need GitLab Premium. They were developed against the API
> reference of GitLab 19.7 and tried on GitLab EE 19.7 without a license and
> against a local stand-in for the Premium endpoints, not on Premium.

`push_rules` goes in `defaults`, in a type or in a project entry.

```yaml
push_rules:
  prevent_secrets: true
  commit_message: "^[A-Z]+-[0-9]+ "
  max_file_size: 50
```

Only the keys that are declared are compared and written, key by key across the
layers, and `null` removes a value an earlier layer set. An empty text empties an
expression. A project that never had push rules gets them created.

Loosening is `sensitive`: turning a check off, emptying or changing an
expression, and a larger `max_file_size` or `0`, which is no limit.

## Keys

<!-- keys:push_rules:start -->
| Key | GitLab attribute | Values | Meaning |
| --- | --- | --- | --- |
| `deny_delete_tag` | `deny_delete_tag` | `true`, `false` | Tags cannot be deleted by a push. |
| `member_check` | `member_check` | `true`, `false` | Commit authors must be users of GitLab. |
| `prevent_secrets` | `prevent_secrets` | `true`, `false` | Refuse files that are likely to hold secrets. |
| `commit_message` | `commit_message_regex` | text | Expression commit messages must match. |
| `commit_message_not` | `commit_message_negative_regex` | text | Expression commit messages must not match. |
| `branch_name` | `branch_name_regex` | text | Expression branch names must match. |
| `author_email` | `author_email_regex` | text | Expression author emails must match. |
| `file_name_not` | `file_name_regex` | text | Expression file names must not match. |
| `max_file_size` | `max_file_size` | 0 to 2147483647 | Largest file in MB; 0 is no limit. |
| `committer_check` | `commit_committer_check` | `true`, `false` | Committers use a verified email. |
| `committer_name_check` | `commit_committer_name_check` | `true`, `false` | The author name matches the GitLab account. |
| `reject_unsigned_commits` | `reject_unsigned_commits` | `true`, `false` | Refuse unsigned commits. |
| `reject_non_dco_commits` | `reject_non_dco_commits` | `true`, `false` | Refuse commits without a sign-off. |
<!-- keys:push_rules:end -->
