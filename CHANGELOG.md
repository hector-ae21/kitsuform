# Changelog

All notable changes to this project are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the
project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.5.0] - 2026-12-26

It now manages the push rules, approvals and protected environments of GitLab Premium, and users
and groups in protected branches and tags. These were developed against the API reference of
GitLab 19.7 and tried on GitLab EE 19.7 without a license and against a local stand-in for the
Premium endpoints, not on Premium.

### Added

- `push_rules` and `approvals` for projects, in every project layer.
- `approval_rules` and `protected_environments` for projects.
- Lists of roles, users and groups in `push` and `merge` of `protected_branches`, and in
  `create` of `protected_tags`.
- `init` writes these from a project that has them.

Protected branches, tags and environments only take groups invited to the project itself.
Approval rules also take the groups above it.

### Changed

- An access entry is only read as a role when GitLab describes it as one, so a group or deploy
  key that the token cannot see is left alone.
- A new branch rule with one level per side is created with that level.
- A saved plan keeps the ids of the users and groups, and the fingerprints of the deploy keys,
  that protections name, and is refused when they differ.
- When a tag rule is not left as asked, the message says what GitLab holds.
- A user search that answers with another user finds nobody.

## [0.4.0] - 2026-12-25

It now manages CI/CD variables, webhooks and deploy keys, without any secret in the policy or
in its output.

### Added

- `variables` for groups, subgroups and projects, with values read from the environment.
- `webhooks` for projects, and for groups on paid tiers, with tokens read from the environment.
- `deploy_keys` for projects. A protected branch may name a key added in the same run.
- `--rotate-secrets`, to write what GitLab does not let be compared.
- `plan --allow-missing-values`, to plan without the secrets of the policy.
- A CI/CD component, `templates/plan.yml`, that plans in merge requests.
- Guides on secrets, on running in CI and on the threat model.

### Changed

- Values that the policy reads from the environment are replaced with `[redacted]` in the free
  text of everything written.
- The removal of a branch or tag rule that holds what a plan cannot show is blocked.
- A protected branch whose deploy key was swapped for another with the same title is not
  written.
- Errors about variables, webhooks and deploy keys do not quote what GitLab says.
- A write that waits for GitLab's rate limit says so on standard error.
- The reason of `blocked.prerequisite` for a change that waits for another no longer mentions
  only visibility.

## [0.3.0] - 2026-12-25

It now manages groups, members and sharing, and can start a policy from what exists.

### Added

- `settings`, `members` and `shared_with` for a group and its `subgroups`, and `members` and
  `shared_with` for projects. `members_mode` and `shared_with_mode` set to `exact` also remove
  direct access that is not listed.
- `inspect config` shows what applies to a group or project, and the file and line of each value.
- `init` writes a policy from what a group has now.

### Changed

- **Breaking for readers of JSON and saved plans:** changes, blocked differences and outcomes have
  `kind` and `path` instead of `project`, `targetId` instead of `projectId`, and errors have
  `kind` and `path`. Plans and results count the `ignored` bot members.
- A write answered with 429 is sent again after the time GitLab asks for, at most 60 seconds,
  up to four attempts.
- Changes of members, shares and labels carry `subjectId`, so a saved plan, or a recheck, does
  not apply to another user, group or label that took the same name.
- A group or project that moved since the plan was shown is not written.
- `state: absent` on a protected tag also removes temporary rules left for it.

## [0.2.0] - 2026-12-25

It can now change GitLab.

### Added

- `apply` shows the plan, asks, reads each family again, writes and reads back every value.
  What changed since the plan was shown is not written. Destructive changes (deleting a label,
  no longer keeping the latest artifacts) also need `--allow-destructive` or the path of their
  group typed.
- Saved plans: `plan --out` writes one, with an expiry, and `apply --plan` applies it only if
  GitLab still gives the same plan. Its format is published in `schema/plan.schema.json`.
- Protected branches, protected tags and labels in the policy, for every layer.
- A protected tag is changed through a temporary rule that lets no one create, such as
  `v**` for `v*`. One left by a run that stopped is removed by the next `apply`. A rule in
  that form, at that level and not declared in the policy, is considered Kitsuform's own.
- `scripts/live-test.mjs` checks the CLI against a real GitLab.

### Changed

- Every change in a plan has an `action` (`create`, `update` or `delete`) and a `projectId`, and
  its `risk` can also be `destructive`.
- `--format json` writes control, bidirectional and invisible characters as `\uXXXX`.
- The names `.` and `..` are refused.
- `apply` needs a token with the `api` scope. The other commands work with `read_api`.

## [0.1.0] - 2026-12-25

First version. It only reads.

### Added

- `plan` compares the settings of every project of the declared groups and their subgroups
  with a YAML policy, with defaults, types and per-project values.
- `audit` reports projects without a description, topics or type, or with too many topics.
- `config validate` checks the policy without contacting GitLab.
- `inspect instance` shows the version and edition of GitLab and the facts of the token.
- Text and JSON output, with published JSON schemas for the policy and the report.
