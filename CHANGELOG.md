# Changelog

All notable changes to this project are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the
project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.3.1] - 2026-12-29

### Changed

- The documentation moved to <https://docs.harrechea.dev/kitsuform/>, in English and Spanish. The links of
  the package point there.

## [1.3.0] - 2026-12-29

### Changed

- Without arguments, `kitsuform` prints its help and exits 0. It exited 2 before. A script that
  relied on that failure must check its arguments.

## [1.2.2] - 2026-12-29

### Fixed

- A reader that closed the output early, as in `kitsuform --help | head -1`, made the command
  print an unhandled `write EPIPE` error. The rest of the output is now dropped and the
  command ends with its own exit status.

## [1.2.1] - 2026-12-29

### Fixed

- The Linux executables of 1.2.0 needed `libatomic`, which many systems do not have, and
  did not start there. They are now built with Node.js 24.24.0 and do not need it.

## [1.2.0] - 2026-12-29

### Added

- Single executables for Linux, macOS and Windows, on x64 and arm64, attached to each GitHub
  release and listed in its `SHA256SUMS`. They run without Node.js. They ignore
  `NODE_OPTIONS`, and the Windows and macOS ones are not signed with a paid certificate.
- A container image for `linux/amd64` and `linux/arm64`, published as
  `ghcr.io/hector-ae21/kitsuform` and `hectorarrechea/kitsuform` on Docker Hub. It runs as a
  user that is not root and can be the image of a GitLab CI job.

## [1.1.2] - 2026-12-28

### Fixed

- The CI/CD component installs by default the version it is published with. The one of 1.1.1
  installed 1.1.0.

## [1.1.1] - 2026-12-28

### Fixed

- `planGroups` refuses a `concurrency` that is not a whole number from 1 to 16, the limits of
  `--concurrency`, with a `KitsuformError` of code `usage.invalid-value`. With `0`, a negative
  number or `NaN` it never finished.

## [1.1.0] - 2026-12-28

### Added

- `url_from` in a webhook names the environment variable that holds its address, for receivers
  whose address is itself a secret, such as chat webhooks. An entry has exactly one of `url` and
  `url_from`. Reports, saved plans and errors show the name of the variable and nothing of the
  address. When the value changes, the plan creates the new webhook and leaves the former one.
  A change of one that is sent over plain `http` says so in its note.
- The warning `webhooks.not-compared`: with `--allow-missing-values`, it names each webhook
  left out of the plan because its `url_from` variable is absent. The CI/CD component prints
  the warnings of the plan in the job log and in the merge request comment.

### Changed

- Secrets read from the environment are also removed from output in their URL-encoded forms,
  and `plan`, `apply` and `audit` take them from the whole policy before asking GitLab
  anything.
- `config.schema.json` no longer requires `url` in a webhook. `config validate` and every
  command that loads the policy require exactly one of `url` and `url_from`.

### Fixed

- A webhook address that starts with `HTTP://` is treated as sent over `http`.
- `value_from`, `url_from` and `token_from` only read variables the environment has, not names
  such as `constructor` that any object inherits.

## [1.0.1] - 2026-12-26

### Added

- The codes `run.unsupported-node` and `run.stale-build`, which the command already reported,
  are registered and documented.
- `plan.schema.json` is attached to the GitHub release, with its checksum, like the other
  schemas.

### Fixed

- With `--format json`, the document of a run that cannot start now has `warnings`, which the
  published output schema requires.

## [1.0.0] - 2026-12-26

The first stable version. [What stays the same in `1.x`](docs/en/releases/compatibility.md) is written
down and checked against recorded files. A policy written for `0.5` keeps working, except
for `project_creation: noone`.

### Security

- On GitLab Enterprise Edition without a Premium license, which includes the Free tier, `0.4.0`
  and `0.5.0` created a CI/CD variable of a group that had an environment scope, and GitLab
  stored it for every environment (`*`). The run reported it as failed, and the variable stayed.
  In each group whose policy gives a variable an `environment`, look for that key with scope
  `*`; unless every environment is meant to have it, remove it, and rotate the value if jobs
  that should not have seen it could run. `1.0.0` blocks the creation before writing where the
  instance says it has no license (plan `free`, from GitLab 19.6) or refuses the webhooks of the
  group. In every case where GitLab is not Community Edition, the value is sent only after GitLab
  shows the scope, using a placeholder first.
- A hidden variable is not created on a GitLab older than 18.0, where it could be stored
  unmasked.
- `planGroups` removes the token and the values read from the environment from what it returns,
  as the command line does.

### Added

- The oldest supported GitLab is 18.0, and an older one gives the warning
  `instance.unsupported-version`.
- A monthly run against the newest and the oldest supported GitLab Community Edition.
- `warnings` in the JSON document, each with a `code` and a `message`.
- Documentation of every diagnostic code and of private certificate authorities.

### Changed

- **Breaking:** the outcome code `declined` is now `blocked.declined`.
- **Breaking:** in the JSON output and the library, `ignored` of a result is now
  `ignoredBots`, `project` of a skipped project and of a finding is now `path`, and `rule` of
  a finding is now `code`.
- **Breaking:** `project_creation` takes `no one` instead of `noone`, as protections do.
  Write `no one`.
- **Breaking:** `loadConfig` takes only the path, and `RunOptions` and `Connection` no longer
  have `now` nor `secrets`; there is no replacement. Set `env` to choose what a run reads.
- **Breaking:** of a `Config`, only `version`, `path`, `hosts` and `sources` are public, and
  only `loadConfig` makes one. Use `inspect config` for what the policy asks of a project.
- Warnings on standard error start with `Warning [code]:`.
- **Breaking:** the package root exports only the types its functions and documents use. The
  internal types, such as those of adapters, of writing and of the shape of the file, are no
  longer exported; there is no replacement.
- Fixes go to the branch `v1.x`. `0.x` gets no more.

### Fixed

- A group variable with an environment scope no longer reaches every environment on an
  Enterprise Edition without GitLab Premium.
- On an instance that says it has no license, the webhooks of a group and what the policy asks
  of GitLab Premium are blocked before anything is written, although GitLab answers for them.
- Deploy keys on a new protected branch are blocked on Community Edition before 18.11, which
  ignored them.
- Where the version or the edition of GitLab cannot be read, what an old or unlicensed one
  would ignore is blocked.
- A run that fails after connecting still reports its warnings, on standard error and in the
  JSON document.
- A webhook that asks for an event its GitLab does not have, such as `milestones` before 18.2,
  is blocked before anything is written, instead of failing when it is read back.
- When GitLab answers its version without data, it is asked once more, and the error says what
  happened.
- The CI/CD component passes `NODE_EXTRA_CA_CERTS` and the certificate file of npm to
  `npm install`, so a registry behind a private certificate authority works.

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
