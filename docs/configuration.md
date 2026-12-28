# The policy file

Kitsuform reads `kitsuform.yml`, or the file given with `--config`. It is one YAML 1.2
document of at most 1 MB.

```yaml
version: 1
host: https://gitlab.com
imports: [presets/base.yml]
groups:
  my-company:
    audit:
      require_description: true
      require_topics: true
      require_type: true
      max_topics: 8
    exclude: [sandbox/*, legacy/old-api]
    defaults:
      general:
        visibility: private
      merge:
        squash: default_on
    types:
      service:
        merge:
          pipelines_must_succeed: true
    projects:
      platform/api:
        type: service
        merge:
          squash: null
      platform/experiment:
        manage: false
```

## Groups and projects

A group can also declare its own settings, members and shares, and those of its subgroups. See
[groups, members and sharing](groups-and-members.md).

A group is named by its full path, such as `my-company` or `my-company/platform`. It
includes the projects of all its subgroups. Projects that are only shared with the group
are not included. Two declared groups cannot contain one another.

Projects, in `projects` and `exclude`, are named by their path below the group. Paths are
compared without regard to case. A project declared in `projects` that the group does not
have is an error, so that a typo is noticed.

## Which value wins

For each setting: `defaults`, then the type of the project, then the project entry. The
last one that writes the key wins. Lists are replaced, not joined.

`null` removes a value set by an earlier layer, so Kitsuform does not manage that setting
for that project. To empty a text, such as a commit template, write `""`.

`members` and `shared_with` are the exception to the lists: the maps of the layers are merged
name by name, without regard to case, and `null` as a value removes a name.

A setting that no layer writes is not managed: Kitsuform does not look at it.

## Imports

`imports` lists files that are merged before the file that names them, first to last. Paths
are relative to that file and must stay inside the directory of the entry file. Cycles are
errors. Every file needs `version: 1`.

Mappings are merged key by key. Any other value, a list included, is replaced.

## The host

`host` says which instance the policy is for. It never decides where the token is sent: the
address comes from `--host`, `KITSUFORM_HOST`, `CI_SERVER_URL` or `https://gitlab.com`, in
that order. When `host` names another instance, the run stops before any request.

The address must use `https`. `http` is accepted only for `localhost`, `127.0.0.1` and
`[::1]`.

## Protected branches, tags and labels

`protected_branches`, `protected_tags` and `labels` are lists, written in `defaults`, in a type
or in a project. A later layer replaces the whole list, and `null` removes it. What the list
does not name is left as it is; `state: absent` removes something.

```yaml
defaults:
  protected_branches:
    - name: main
      push: no one
      merge: maintainers
      deploy_keys: [release]
    - name: old/*
      state: absent
  protected_tags:
    - name: v*
      create: maintainers
  labels:
    - name: defect
      color: "#d9534f"
      description: Something is broken
      renamed_from: bug
```

### Protected branches

A rule is matched by its name, wildcards included. A key you do not write keeps what GitLab
has. Protecting a new branch needs `push` and `merge`. `deploy_keys` names, by title, keys of
the project that have write access; `[]` removes them all.

### Protected tags

`create` says who may create a tag that matches the name. With one level, a rule that allows
users, groups or several roles is not replaced.

With GitLab Premium, `push`, `merge` and `create` also take a list of
[roles, users and groups](approvals-and-environments.md#users-and-groups-in-protected-branches-and-tags).

### Labels

Only labels of the project are managed. One that a group above already has is reported as
blocked: change it in the group. `renamed_from` renames a label, keeping it on its issues and
merge requests. Colors are compared after turning names and short forms into `#rrggbb`.

## Variables, webhooks and deploy keys

The lists `variables`, `webhooks` and `deploy_keys` are explained in
[variables, webhooks and deploy keys](secrets.md). A later layer replaces each list whole, as
with the other lists. `variables` and `webhooks` may also be written on a group and its
subgroups.

## Errors

Unknown keys, wrong values, duplicate keys, undefined types and anything that looks like a
GitLab token are errors. All problems are listed at once, with file and line.

## JSON schema

[`schema/config.schema.json`](../schema/config.schema.json) describes the file. Editors that
use the YAML language server can read it from a first line such as:

```yaml
# yaml-language-server: $schema=./node_modules/@hector21/kitsuform/schema/config.schema.json
```

## Keys

<!-- keys:start -->

### Top of the file

| Key | Values | Meaning |
| --- | --- | --- |
| `version` | `1` | Version of the format. Required in every file. |
| `host` | text | The instance this policy is for. It is checked, never used as the address. |
| `imports` | list of texts | Files merged before this one, relative to this file. |
| `groups` | mapping | Groups, by full path. Subgroups are included. |

### Group

| Key | Values | Meaning |
| --- | --- | --- |
| `settings` | mapping | The group itself. |
| `members` | mapping | Direct members, by username. |
| `members_mode` | `additive`, `exact` | `exact` also removes direct access that is not listed. Default `additive`. |
| `shared_with` | mapping | Groups it is shared with, by full path. |
| `shared_with_mode` | `additive`, `exact` | `exact` also removes direct access that is not listed. Default `additive`. |
| `variables` | list of entries | CI/CD variables. |
| `webhooks` | list of entries | Webhooks. |
| `subgroups` | mapping | Subgroups, by path below the group. |
| `audit` | mapping | Checks that `audit` runs. |
| `exclude` | list of texts | Project paths below the group to leave out. `*` matches within a segment, `**` across. |
| `defaults` | mapping | Settings of every project of the group. |
| `types` | mapping | Named sets of settings. |
| `projects` | mapping | Single projects, by path below the group. |

### `audit`

| Key | Values | Meaning |
| --- | --- | --- |
| `require_description` | `true`, `false` | Report projects without a description. |
| `require_topics` | `true`, `false` | Report projects without topics. |
| `require_type` | `true`, `false` | Report projects that the file gives no type. |
| `max_topics` | 0 to 1000 | Report projects with more topics than this. |

### Project entry, besides the settings

| Key | Values | Meaning |
| --- | --- | --- |
| `type` | text | Name of one of the types of the group. |
| `manage` | `true`, `false` | `false` leaves the project alone. Default `true`. |

### Group settings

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

### Settings: `general`

| Key | GitLab attribute | Values | Meaning |
| --- | --- | --- | --- |
| `description` | `description` | text, at most 2000 characters | Description of the project. |
| `visibility` | `visibility` | `private`, `internal`, `public` | Who can see the project. |
| `topics` | `topics` | list of texts | Topics. Order and repeats that differ only in case are ignored. |
| `default_branch` | `default_branch` | text | Default branch. |
| `lfs` | `lfs_enabled` | `true`, `false` | Git LFS. |
| `request_access` | `request_access_enabled` | `true`, `false` | Users can request access. |
| `service_desk` | `service_desk_enabled` | `true`, `false` | Service Desk. |
| `emails` | `emails_enabled` | `true`, `false` | Email notifications. |

### Settings: `features`

| Key | GitLab attribute | Values | Meaning |
| --- | --- | --- | --- |
| `issues` | `issues_access_level` | `disabled`, `private`, `enabled` | Issues. |
| `merge_requests` | `merge_requests_access_level` | `disabled`, `private`, `enabled` | Merge requests. |
| `forks` | `forking_access_level` | `disabled`, `private`, `enabled` | Forks. |
| `repository` | `repository_access_level` | `disabled`, `private`, `enabled` | Repository. |
| `wiki` | `wiki_access_level` | `disabled`, `private`, `enabled` | Wiki. |
| `snippets` | `snippets_access_level` | `disabled`, `private`, `enabled` | Snippets. |
| `ci_cd` | `builds_access_level` | `disabled`, `private`, `enabled` | CI/CD. |
| `container_registry` | `container_registry_access_level` | `disabled`, `private`, `enabled` | Container registry. |
| `analytics` | `analytics_access_level` | `disabled`, `private`, `enabled` | Analytics. |
| `releases` | `releases_access_level` | `disabled`, `private`, `enabled` | Releases. |
| `environments` | `environments_access_level` | `disabled`, `private`, `enabled` | Environments. |
| `feature_flags` | `feature_flags_access_level` | `disabled`, `private`, `enabled` | Feature flags. |
| `infrastructure` | `infrastructure_access_level` | `disabled`, `private`, `enabled` | Infrastructure. |
| `monitor` | `monitor_access_level` | `disabled`, `private`, `enabled` | Monitor. |
| `model_experiments` | `model_experiments_access_level` | `disabled`, `private`, `enabled` | Model experiments. |
| `model_registry` | `model_registry_access_level` | `disabled`, `private`, `enabled` | Model registry. |
| `security_and_compliance` | `security_and_compliance_access_level` | `disabled`, `private`, `enabled` | Security and compliance. |
| `pages` | `pages_access_level` | `disabled`, `private`, `enabled`, `public` | Pages. |

### Settings: `merge`

| Key | GitLab attribute | Values | Meaning |
| --- | --- | --- | --- |
| `method` | `merge_method` | `merge`, `rebase_merge`, `ff` | Merge method. |
| `squash` | `squash_option` | `never`, `always`, `default_on`, `default_off` | Squash commits when merging. |
| `delete_source_branch` | `remove_source_branch_after_merge` | `true`, `false` | Delete the source branch by default. |
| `pipelines_must_succeed` | `only_allow_merge_if_pipeline_succeeds` | `true`, `false` | Merge only if the pipeline succeeds. |
| `skipped_pipelines_succeed` | `allow_merge_on_skipped_pipeline` | `true`, `false` | A skipped pipeline counts as successful. |
| `threads_must_be_resolved` | `only_allow_merge_if_all_discussions_are_resolved` | `true`, `false` | Merge only if all threads are resolved. |
| `resolve_outdated_threads` | `resolve_outdated_diff_discussions` | `true`, `false` | Resolve threads on lines that a push changed. |
| `show_create_link` | `printing_merge_request_link_enabled` | `true`, `false` | Show the link to create a merge request after a push. |
| `merge_commit_template` | `merge_commit_template` | text | Template of merge commit messages. |
| `squash_commit_template` | `squash_commit_template` | text | Template of squash commit messages. |
| `suggestion_commit_message` | `suggestion_commit_message` | text | Commit message of applied suggestions. |
| `merged_results_pipelines` | `merge_pipelines_enabled` | `true`, `false` | Merged results pipelines. |
| `merge_trains` | `merge_trains_enabled` | `true`, `false` | Merge trains. |

### Settings: `ci`

| Key | GitLab attribute | Values | Meaning |
| --- | --- | --- | --- |
| `config_path` | `ci_config_path` | text | Path of the CI/CD configuration file. |
| `git_strategy` | `build_git_strategy` | `fetch`, `clone` | How jobs get the code. |
| `git_depth` | `ci_default_git_depth` | 0 to 1000 | Depth of the clone; 0 is unlimited. |
| `timeout` | `build_timeout` | 600 to 2592000 | Job timeout in seconds. |
| `public_jobs` | `public_jobs` | `true`, `false` | Job logs and artifacts are visible without membership. |
| `shared_runners` | `shared_runners_enabled` | `true`, `false` | Instance runners. |
| `group_runners` | `group_runners_enabled` | `true`, `false` | Group runners. |
| `auto_cancel_pending_pipelines` | `auto_cancel_pending_pipelines` | `true`, `false` | Cancel redundant pending pipelines. |
| `prevent_outdated_deployments` | `ci_forward_deployment_enabled` | `true`, `false` | Prevent outdated deployment jobs. |
| `allow_rollback_deployments` | `ci_forward_deployment_rollback_allowed` | `true`, `false` | Allow job retries for rollbacks. |
| `separated_caches` | `ci_separated_caches` | `true`, `false` | Separate caches for protected branches. |
| `keep_latest_artifact` | `keep_latest_artifact` | `true`, `false` | Keep the latest artifacts. |
| `auto_devops` | `auto_devops_enabled` | `true`, `false` | Auto DevOps. |

### Settings: `push_rules`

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

### Settings: `approvals`

| Key | GitLab attribute | Values | Meaning |
| --- | --- | --- | --- |
| `reset_on_push` | `reset_approvals_on_push` | `true`, `false` | A push removes the approvals. |
| `author_approval` | `merge_requests_author_approval` | `true`, `false` | Authors may approve. |
| `committer_approval` | `merge_requests_disable_committers_approval` | `true`, `false` | Committers may approve. |
| `overrides_per_merge_request` | `disable_overriding_approvers_per_merge_request` | `true`, `false` | Approvers can be changed in each merge request. |
| `require_reauthentication` | `require_reauthentication_to_approve` | `true`, `false` | Approving asks to sign in again. |
| `reset_code_owners` | `selective_code_owner_removals` | `true`, `false` | A push removes the approvals of the code owners of what changed. Needs reset_on_push off. |

### Entries of `protected_branches`

| Key | Values | Meaning |
| --- | --- | --- |
| `name` | text | Name; `*` is a wildcard. |
| `push` | `no one`, `developers`, `maintainers`, `administrators`, or a list of `level`, `user` or `group` entries | Who may push. Needed to protect a new branch. |
| `merge` | `no one`, `developers`, `maintainers`, `administrators`, or a list of `level`, `user` or `group` entries | Who may merge. Needed to protect a new branch. |
| `allow_force_push` | `true`, `false` | Force push. A new protection defaults to `false`. |
| `deploy_keys` | list of texts | Titles of the deploy keys that may push. |
| `state` | `present`, `absent` | `absent` removes it. Default `present`. |

### Entries of `protected_tags`

| Key | Values | Meaning |
| --- | --- | --- |
| `name` | text | Name; `*` is a wildcard. |
| `create` | `no one`, `developers`, `maintainers`, `administrators`, or a list of `level`, `user` or `group` entries | Who may create a matching tag. |
| `state` | `present`, `absent` | `absent` removes it. Default `present`. |

### Entries of `labels`

| Key | Values | Meaning |
| --- | --- | --- |
| `name` | text | Name, without commas. |
| `color` | text | `#RGB`, `#RRGGBB` or a CSS color name. |
| `description` | text, at most 255 characters | Description. |
| `renamed_from` | text | The former name, to rename that label instead of creating one. |
| `state` | `present`, `absent` | `absent` removes it. Default `present`. |

### Entries of `variables`

| Key | Values | Meaning |
| --- | --- | --- |
| `key` | text | Name of letters, digits and `_`. |
| `environment` | text, at most 255 characters | Environment scope. Default `*`. |
| `value_from` | text | Environment variable that holds the value where Kitsuform runs. |
| `allow_empty` | `true`, `false` | Write an empty value when that variable is missing or empty. |
| `masked` | `true`, `false` | Hide the value in job logs. |
| `hidden` | `true`, `false` | Never show the value again. Only at creation. |
| `protected` | `true`, `false` | Only for protected branches and tags. |
| `raw` | `true`, `false` | Do not expand `$` in the value. |
| `type` | `env_var`, `file` | How jobs receive it. |
| `description` | text, at most 255 characters | Description. |
| `state` | `present`, `absent` | `absent` removes it. Default `present`. |

### Entries of `webhooks`

| Key | Values | Meaning |
| --- | --- | --- |
| `url` | text | The exact address, which identifies the webhook. An entry has exactly one of `url` and `url_from`. |
| `url_from` | text | Environment variable that holds the address, for one that is itself a secret. An entry has exactly one of `url` and `url_from`. |
| `events` | list of `push`, `tag_push`, `merge_requests`, `issues`, `confidential_issues`, `notes`, `confidential_notes`, `pipelines`, `jobs`, `wiki_pages`, `deployments`, `feature_flags`, `releases`, `milestones`, `emoji`, `access_tokens` | The events that send it. A new webhook defaults to `push`. |
| `branch_filter` | text | Branches whose push events are sent. |
| `ssl_verification` | `true`, `false` | Verify the certificate of the receiver. |
| `token_from` | text | Environment variable that holds the secret token. |
| `state` | `present`, `absent` | `absent` removes it. Default `present`. |

### Entries of `deploy_keys`

| Key | Values | Meaning |
| --- | --- | --- |
| `key` | text | The public key. |
| `title` | text, at most 255 characters | Title, needed to add it. |
| `can_push` | `true`, `false` | Write access to the repository. A new key defaults to `false`. |
| `state` | `present`, `absent` | `absent` removes it. Default `present`. |

### Entries of `approval_rules`

| Key | Values | Meaning |
| --- | --- | --- |
| `name` | text, at most 1024 characters | Name of the rule. |
| `required` | 0 to 100 | Approvals needed. |
| `users` | list of texts | Usernames of members who may approve. |
| `groups` | list of texts | Full paths of groups who may approve. |
| `branches` | `all protected`, or a list of branch names | Protected branches it applies to; an empty list is every branch. |
| `any` | `true`, `false` | The one rule any eligible user can fulfil; it takes no users or groups. |
| `state` | `present`, `absent` | `absent` removes it. Default `present`. |

### Entries of `protected_environments`

| Key | Values | Meaning |
| --- | --- | --- |
| `name` | text, at most 255 characters | Name of the environment. |
| `deploy` | list of `level`, `user` or `group` entries | Who may deploy. Needed to protect a new environment. |
| `approvals` | list of `level`, `user` or `group` entries, each with `required` | Who approves a deployment, and how many approvals of each. |
| `state` | `present`, `absent` | `absent` removes it. Default `present`. |

<!-- keys:end -->
