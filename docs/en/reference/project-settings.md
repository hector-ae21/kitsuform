---
title: Project settings
description: Every key of the general, features, merge and ci sections of a project.
---

These keys go in `defaults`, in a type or in a project entry. All are available
since 0.1.0. `apply` writes them since 0.2.0.

A Guest, Reporter or Developer token does not get the settings under `ci`, so they
are reported as blocked. On Community Edition, `merge.merged_results_pipelines`
and `merge.merge_trains` are not available.

## general

<!-- keys:general:start -->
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
<!-- keys:general:end -->

## features

<!-- keys:features:start -->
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
<!-- keys:features:end -->

## merge

<!-- keys:merge:start -->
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
<!-- keys:merge:end -->

## ci

<!-- keys:ci:start -->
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
<!-- keys:ci:end -->
