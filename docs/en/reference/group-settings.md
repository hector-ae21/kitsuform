---
title: Group settings
description: Every key of the settings of a group and its subgroups, and how they are applied.
---

*Available since 0.3.0.*

These keys go in `settings` of a declared group or subgroup. Changing them needs a
token with the `Owner` role.

<!-- keys:group_settings:start -->
| Key | GitLab attribute | Values | Meaning |
| --- | --- | --- | --- |
| `description` | `description` | text, at most 500 characters | Description of the group. |
| `visibility` | `visibility` | `private`, `internal`, `public` | Who can see the group. |
| `request_access` | `request_access_enabled` | `true`, `false` | Users can request access. |
| `project_creation` | `project_creation_level` | `no one`, `owner`, `maintainer`, `developer`, `administrator` | Who can create projects. |
| `subgroup_creation` | `subgroup_creation_level` | `owner`, `maintainer` | Who can create subgroups. |
| `two_factor.required` | `require_two_factor_authentication` | `true`, `false` | Members must use two-factor. |
| `two_factor.grace_period` | `two_factor_grace_period` | 0 to 100000 | Hours before two-factor is enforced. |
| `lfs` | `lfs_enabled` | `true`, `false` | Git LFS. |
| `emails` | `emails_enabled` | `true`, `false` | Email notifications. |
| `mentions` | `mentions_disabled` | `true`, `false` | The group can be mentioned. |
| `lock_sharing` | `share_with_group_lock` | `true`, `false` | Projects cannot be shared with other groups. |
| `prevent_outside_sharing` | `prevent_sharing_groups_outside_hierarchy` | `true`, `false` | Only groups of the hierarchy can be invited. Top-level groups only. |
| `shared_runners` | `shared_runners_setting` | `enabled`, `disabled_and_overridable`, `disabled_and_unoverridable` | Instance runners. |
| `default_branch` | `default_branch` | text | Default branch of new projects. |
| `default_branch_protection.push` | `default_branch_protection_defaults.allowed_to_push` | `no one`, `developers`, `maintainers`, `administrators` | Who may push to it in new projects. |
| `default_branch_protection.merge` | `default_branch_protection_defaults.allowed_to_merge` | `no one`, `developers`, `maintainers`, `administrators` | Who may merge into it. |
| `default_branch_protection.allow_force_push` | `default_branch_protection_defaults.allow_force_push` | `true`, `false` | Force push. |
| `default_branch_protection.developers_can_initial_push` | `default_branch_protection_defaults.developer_can_initial_push` | `true`, `false` | Developers may make the first push. |
<!-- keys:group_settings:end -->

## How they are applied

All but the visibility are written in one request.

- **Visibility.** Nothing can be wider than the group it is in. A group is widened
  only after its settings, members and shares, and only when none of them is
  blocked or failed. Groups go from the top down. A narrower visibility is applied
  from the bottom up: first projects, then subgroups, then the group. A group that
  would stay narrower than something inside it, or wider than the group above, is
  `conflict.visibility`.
- **Protection of new projects.** GitLab replaces `default_branch_protection` as a
  whole, so Kitsuform sends all four parts and takes the ones you did not declare
  from GitLab. A rule that names users or several levels cannot be sent back:
  `conflict.access-levels`.
- **Subgroups.** `prevent_outside_sharing` exists only on a top-level group
  (`unavailable.setting` elsewhere). `lock_sharing` and `shared_runners` also
  change every subgroup, and the plan says so.

These changes are marked `sensitive`: a wider visibility, access requests turned
on, two-factor turned off or given longer, project or subgroup creation opened to
a lower role, a lock on sharing turned off and a looser protection of new
branches.
