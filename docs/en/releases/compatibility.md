---
title: Compatibility
description: Node.js and GitLab versions, what is blocked where, and what stays the same in 1.x.
---

| Requirement | Version |
| --- | --- |
| Node.js | 24 or newer, for the npm package |
| GitLab | 18.0.0 or newer |

Since 1.2.0 the [executables and the container image](../getting-started/install.md) run
without an installed Node.js. The executables are for Linux, macOS and Windows on x64 and
arm64; the Linux ones need
[glibc 2.28 or newer and `libstdc++`](../getting-started/install.md#linux-executables). The image
is for `linux/amd64` and `linux/arm64`.

An instance older than that is not stopped: every run warns with
`instance.unsupported-version`. A setting that an instance does not return is reported as blocked
(`unavailable.setting`), not guessed. So is what an instance would accept and then ignore:

| What | Where |
| --- | --- |
| Deploy keys on a branch rule that does not exist yet | Community Edition before 18.11, and an unknown edition before 18.11 |
| The `milestones` event of a webhook | Projects before 18.2, groups before 18.3 |
| An environment scope on a new CI/CD variable of a group | Enterprise Edition without GitLab Premium, and an unknown edition without it |
| Webhooks of a group, push rules, approvals, approval rules, protected environments, and users, groups or several roles in protections | An instance that says it has no license (plan `free`, from 19.6) |
| A new hidden CI/CD variable | Before 18.0.0 |

Before 19.6, and where GitLab names no plan, such as GitLab.com, a missing license is only seen
when GitLab refuses what needs it. A new scoped variable of a group does not depend on that: its
value is [sent only once the scope is shown](../guides/secrets.md#cicd-variables).

Where the version cannot be read, the deploy keys (unless the edition is Enterprise), the
`milestones` event and hidden variables are blocked as on an old one.

GitLab before 19.0 does not say whether a webhook has a token, so a token removed by hand is not
noticed there.

Kitsuform was measured against GitLab Community Edition 18.0.0, 18.8.11 and 19.7.0, and against
Enterprise Edition 18.0.0 and 19.7.0 without a license.

A scheduled run checks Kitsuform every month against the newest GitLab Community Edition and
against the oldest supported one.

## What stays the same in 1.x

A new minor or patch version of `1.x` does not break what is listed here. A change that would
break it waits for the next major version.

| Contract | What you can rely on |
| --- | --- |
| Policy file, `version: 1` | A file that loads keeps loading, and means the same. New keys are optional. |
| Commands and options | Names, accepted values, defaults, limits and the environment variables they read stay. |
| Exit codes | `0` to `5` keep their meaning, and a situation keeps its exit code. |
| [Diagnostic codes](../reference/codes.md), such as `config.invalid` | A code is never removed or used for something else. |
| JSON output, `schemaVersion: 1` | A field keeps its name, type and meaning, and a list of values stays closed, except `code`. |
| Saved plan, `schemaVersion: 1` | The fields of [`plan.schema.json`](https://github.com/hector-ae21/kitsuform/blob/v1.3.1/schema/plan.schema.json) stay. A saved plan of 1.0 is still read and validated, and applied only by the version that wrote it. |
| [Library](../reference/api.md) | What the package root exports keeps its name, its arguments and what it returns. Of a `Config`, only `version`, `path`, `hosts` and `sources` are for callers: pass the object back as it is. |
| CI/CD component | Its inputs stay, and a new one is optional. The defaults of `stage`, `config` and `args` stay. |
| Token | `read_api` is enough to read and `apply` needs `api`. |

The contracts are recorded as files in [`test/fixtures/contract/1.0`](https://github.com/hector-ae21/kitsuform/tree/v1.3.1/test/fixtures/contract/1.0),
and a test compares every change with them.

Since 1.3.0, running with no arguments shows the help with exit code `0`; before it was a usage
error, `2`.

### What can be added

A minor version can add keys, commands, options, output fields, codes, component inputs,
exports and members of a type that Kitsuform returns. A program that reads the output should
ignore a field it does not know, and treat an unknown code by the exit code. The published
schemas refuse unknown fields, so validate a document with the schema of the version that wrote
it.

### What is not covered

- **Text written for people**: messages, reasons, warnings, the text output and its layout. Use
  `--format json` and the codes in a script.
- **Applying a saved plan with another version.** The version that saved a plan is the one that
  applies it; any other reads it and refuses it with `plan.mismatch`.
- **Which requests are sent to GitLab**, how many, and in what order.
- **Files inside the package** that the package root does not export.
- **What GitLab decides.** When GitLab removes or changes a setting, Kitsuform follows in a
  minor version, and the changelog says so.

Three more changes can arrive without a major version:

- **A security fix** can refuse something that was accepted when accepting it is the problem.
- **A bug fix** can change a result that contradicted the documentation.
- **A Node.js or GitLab version** can stop being supported in a minor version once its vendor
  no longer maintains it. The changelog says so.

### How something is retired

1. A minor version announces it in the changelog and, where it can, warns when it is used. It
   keeps working.
2. The next major version can remove it. The changelog says what to use instead.

## Support of versions

The newest `1.x` gets features and fixes, from the branch `v1.x`. `0.x` gets no more fixes:
[upgrade to 1.0](upgrading.md). A policy written for `0.5` keeps working. [SECURITY.md](https://github.com/hector-ae21/kitsuform/blob/v1.3.1/.github/SECURITY.md)
says which versions are supported.

## GitLab Premium

[Push rules, approvals and protected environments](../guides/approvals-and-environments.md), and users or
groups in protected branches and tags, need GitLab Premium. They were developed against the API
reference of GitLab 19.7 and tried on GitLab EE 19.7 without a license and against a local
stand-in for the Premium endpoints, not on Premium.

The [CI/CD component](../guides/run-in-ci.md) and the
[scheduled apply](../guides/correct-drift.md) were run in real pipelines on a
local GitLab 19.7, with Kitsuform 0.4.0. On GitLab.com the component is in the
[CI/CD catalog](https://gitlab.com/explore/catalog/hectorlazaroarrechea/kitsuform).

## The role of the token

Use a group access token with the `Maintainer` role. The `read_api` scope is enough to read;
`apply` needs `api`. Measured
with group tokens of the `read_api` scope: a Guest, Reporter or Developer token does not get the CI
settings, so everything under `ci` is reported as blocked, and a Guest gets even less. A
Maintainer token gets every setting of a project.

Changing the settings, members, shares or variables of a group needs the `Owner` role.

## Editions

On Community Edition, `merge.merged_results_pipelines` and `merge.merge_trains` are not
available, and neither are the webhooks of a group or anything listed under GitLab Premium. CI/CD variables of groups and projects,
with environment scopes, hidden variables included, work there.
