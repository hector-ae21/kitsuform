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

<!-- keys:end -->
