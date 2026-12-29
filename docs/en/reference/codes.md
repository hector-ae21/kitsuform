---
title: Blocked and error codes
description: Every code Kitsuform reports for blocked differences, outcomes and failures.
---

A code keeps its meaning. Use codes in scripts instead of messages.

## Blocked differences

A plan reports these for a difference that cannot be applied.

| Code | Meaning |
| --- | --- |
| `unavailable.setting` | GitLab did not return the setting. Most often the role of the token is too low; otherwise the edition, tier or version lacks it. |
| `conflict.visibility` | A project or group would be wider than its group, or a group narrower than something inside it. |
| `conflict.access-levels` | A rule or environment holds users, groups or roles that cannot be sent back or expressed, or that a plan cannot show. |
| `conflict.rule-type` | An approval rule of another kind has the name, or GitLab keeps the rule itself. |
| `conflict.not-member` | A named user is not a member of the project, or a group does not reach it. |
| `unknown.branch` | An approval rule names a branch that is not protected. |
| `conflict.inherited` | A group above owns the rule or label, or already gives a higher level. |
| `conflict.self` | The change would touch the user the token acts as, or its access. |
| `conflict.last-owner` | The group would be left without a direct owner who is an active person. |
| `conflict.own-group` | A share with its own group or one above it. |
| `conflict.sharing-locked` | The group does not allow this share. |
| `incomplete.rule` | A new protection or approval rule lacks what it needs. |
| `unknown.deploy-key` | A title that does not name exactly one deploy key with write access. |
| `unknown.user` | A username GitLab does not know, or one that may be a bot. |
| `unknown.group` | A group the token cannot see. |
| `missing.value` | The environment variable that holds a value is missing or empty. For `url_from`, also when it holds no address a webhook can have. |
| `conflict.hidden` | `hidden` can only be decided when a variable is created, or an approval rule has groups the token cannot see. |
| `conflict.masked` | GitLab would not mask the value. |
| `conflict.duplicate` | The same webhook or variable is declared or held twice. |
| `conflict.shared-title` | A deploy key with another title; titles are shared between projects. |

## Outcomes of apply

A change that `apply` does not make has one of the codes above, or one of these.
A failed write may also carry a `gitlab.` code.

| Code | Meaning |
| --- | --- |
| `blocked.declined` | The changes were not confirmed. |
| `destructive.not-allowed` | The group has destructive changes, so none of it was applied. |
| `conflict.changed` | GitLab changed since the plan was shown. Plan again. |
| `blocked.prerequisite` | Something it waits for was not made. |
| `unavailable.graphql` | The change needs the GraphQL API, which the instance does not offer for it. |
| `verify.mismatch` | GitLab does not hold the value that was written. |
| `verify.unreadable` | The write could not be read back. |
| `bridge.leftover` | The rule was changed, but its temporary rule could not be removed. |

## Warnings

A warning does not change the exit code. It goes to standard error, starting with
`Warning [code]:`, and in the JSON document to `warnings`.

| Code | Meaning |
| --- | --- |
| `auth.expiring` | The token expires within 14 days. |
| `instance.unsupported-version` | GitLab is older than the oldest supported version. |
| `missing.not-compared` | Values were not compared: their environment variables are absent. |
| `secret.too-short` | A value is too short to be hidden safely. |
| `webhooks.not-compared` | A webhook was left out of the plan: its `url_from` variable is absent. Since 1.1.0. |
| `environment.inherited-members` | A group in a protected environment also lets in the members it inherits. |
| `audit.no-rules` | A group audited declares no rule. |
| `plan.not-saved` | The plan was not saved: something could not be read. |

## Failures of a run or a group

| Code | Exit | Meaning |
| --- | --- | --- |
| `usage.unknown-command` | 2 | Unknown or missing command. |
| `usage.unknown-option` | 2 | Unknown option. |
| `usage.unused-option` | 2 | The command does not use the option, or two options do not go together. |
| `usage.missing-value` | 2 | An option or command lacks a value. |
| `usage.invalid-value` | 2 | A value is not accepted. |
| `usage.repeated-option` | 2 | An option is given twice. |
| `usage.invalid-host` | 2 | The address is not an accepted URL. |
| `usage.unknown-group` | 2 | `--group` is not a group of the policy. |
| `usage.unknown-project` | 2 | `--project` is not a project of the selected groups. |
| `usage.unknown-type` | 2 | `--type` is not a type of the selected groups. |
| `run.unsupported-node` | 2 | Node.js is older than 24. |
| `run.stale-build` | 2 | In a checkout of the repository, `src/` is newer than the build the command runs. |
| `config.unreadable` | 2 | The policy file cannot be read. |
| `config.invalid` | 2 | The policy has problems, listed with file and line. |
| `config.host-mismatch` | 2 | The `host` of the policy is not the address of the run. |
| `config.unknown-project` | 2 | A declared project is not in the group. |
| `config.unknown-subgroup` | 2 | A declared subgroup is not in the group. |
| `init.exists` | 2 | The file of `init` already exists. |
| `init.unwritable` | 2 | The file of `init` cannot be written. |
| `plan.unwritable` | 2 | The plan cannot be saved. |
| `plan.invalid` | 2 | The file is not a saved plan. |
| `plan.mismatch` | 2 | The saved plan is from another version, policy, instance or user. |
| `plan.expired` | 2 | The saved plan has expired. |
| `plan.stale` | 2 | The saved plan no longer matches GitLab. |
| `auth.missing` | 3 | No token. |
| `auth.malformed` | 3 | The token is too short or has characters a token cannot have. |
| `auth.inactive` | 3 | The token is revoked or no longer active. |
| `auth.scope` | 3 | The scope is not enough. |
| `gitlab.auth` | 3 | GitLab rejected the token. |
| `gitlab.forbidden` | 3 | The token is not allowed to do this. |
| `gitlab.not-found` | 3 | Not found, or the token cannot see it. |
| `gitlab.moved` | 2 | The project or group moved, or the address redirects. |
| `gitlab.rate-limit` | 5 | GitLab is limiting requests. |
| `gitlab.unavailable` | 5 | GitLab could not be reached or failed. |
| `gitlab.invalid` | 5 | GitLab refused the request. |
| `gitlab.protocol` | 5 | GitLab answered something unexpected. |
| `gitlab.unreadable` | 4 | GitLab did not return what a rule needs. |
| `run.unexpected` | 5 | An unexpected error. |

A single project that cannot be read becomes a `Not read` entry and gives exit
code 4, except for a rejected token or a failing GitLab. See
[exit codes](exit-codes.md).
