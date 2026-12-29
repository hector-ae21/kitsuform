---
title: Upgrade from 0.x to 1.0
description: Each breaking change of Kitsuform 1.0 with before and after, and the security check for scoped group variables.
---

A policy written for `0.5` keeps working, except for `project_creation: noone`.

```console
npm install --global @hector21/kitsuform@1.3.0
kitsuform --version
kitsuform config validate
```

A saved plan is applied only by the version that wrote it, so make new ones.
GitLab 18.0 is the oldest supported version; see
[compatibility](compatibility.md).

## Check the scoped variables of your groups

> [!CAUTION]
> **Security: scoped group variables created by 0.4.0 and 0.5.0**
>
> On GitLab Enterprise Edition without a Premium license, which includes the
> Free tier, `0.4.0` and `0.5.0` created a CI/CD variable of a group that had an
> environment scope, and GitLab stored it for every environment (`*`). The run
> reported it as failed, and the variable stayed.

You are affected if you ran `apply` with `0.4.0` or `0.5.0` on such an instance
and your policy gives a variable of a group an `environment`.

1. **Look.** In each such group, open **Settings > CI/CD > Variables** and find
   that key with the environment `All (default)`.
2. **Remove** it, unless every environment is meant to have it.
3. **Rotate** the value if jobs that should not have seen it could run.

`1.0.0` blocks the creation before writing where the instance says it has no
license or refuses the webhooks of the group. See
[how 1.0 creates these variables](../guides/secrets.md#cicd-variables).

## Policy file

### `project_creation`

It now takes `no one`, as protections do.

<!-- tabs -->

#### 0.x

```yaml
settings:
  project_creation: noone
```

#### 1.0

```yaml
settings:
  project_creation: no one
```

<!-- /tabs -->

## Scripts that read the output

### The declined outcome

The outcome code `declined` is now `blocked.declined`.

<!-- tabs -->

#### 0.x

```json
{ "status": "blocked", "code": "declined" }
```

#### 1.0

```json
{ "status": "blocked", "code": "blocked.declined" }
```

<!-- /tabs -->

### Renamed fields

These changed in the JSON output and in the library.

| Where | 0.x | 1.0 |
| --- | --- | --- |
| A result | `ignored` | `ignoredBots` |
| A skipped project | `project` | `path` |
| A finding of an audit | `project` | `path` |
| A finding of an audit | `rule` | `code` |

## Library

| What | 0.x | 1.0 |
| --- | --- | --- |
| `loadConfig` | Took more than the path. | Takes only the path. |
| `RunOptions`, `Connection` | Had `now` and `secrets`. | Neither, with no replacement. Set `env` to choose what a run reads. |
| `Config` | Every member was public. | Only `version`, `path`, `hosts` and `sources`, and only `loadConfig` makes one. Use `inspect config` for what the policy asks of a project. |
| Types of the package root | Included internal ones, such as those of adapters, of writing and of the shape of the file. | Only those that its functions and documents use, with no replacement. |

## Also new

- `warnings` in the [JSON document](../reference/json-output.md), and warnings on
  standard error start with `Warning [code]:`.
- An instance older than 18.0 gives the warning `instance.unsupported-version`.
- More is [blocked before writing](compatibility.md) on old and unlicensed
  instances.
- The CI/CD component passes a
  [private certificate authority](../guides/private-certificate-authority.md) to
  `npm install`. If you copied the job, copy it again.
