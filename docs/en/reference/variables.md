---
title: CI/CD variables
description: Keys of variables, how values are read and compared, masked and hidden variables.
---

*Available since 0.4.0.*

`variables` is a list for a group, a declared subgroup, and projects through
`defaults`, `types` and `projects`. A later layer replaces the list whole. An
entry is the variable with that `key` and that `environment` scope. What the list
does not name is left alone, and a key left out of an entry is not managed.

```yaml
variables:
  - key: DEPLOY_TOKEN
    environment: production
    value_from: ACME_DEPLOY_TOKEN
    masked: true
    protected: true
    raw: true
  - { key: LEGACY_KEY, state: absent }
```

## Keys

<!-- keys:variables:start -->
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
<!-- keys:variables:end -->

An environment scope on a variable of a group needs GitLab Premium on Enterprise
Edition. See
[when such a variable is created](../guides/secrets.md#cicd-variables).

## Values

The value is read from the environment variable that `value_from` names, and
compared with what GitLab holds. The plan says `"value": "differs"`, and nothing
else about it. A new variable says `"value": "set"`. Spaces and line ends are
kept, also at the end of a file. The plan also shows `value_from`.

- Without `value_from` only the attributes are managed. A new variable then
  cannot be made.
- A missing or empty environment variable blocks the entry (`missing.value`),
  unless `allow_empty: true`, which then writes an empty value.
- `value_from` cannot name `KITSUFORM_TOKEN` or `GITLAB_TOKEN`, in any case of
  letters.
- A name that is not written in capitals, digits and `_` may be a secret written
  by mistake: it is shown as `not shown`.
- Writing over a value is `destructive`, and so is a removal.
- Taking off `masked` or `protected` is `sensitive`. So is a new variable whose
  environment scope covers one the key already has.
- GitLab does not mask a value with spaces or several lines, one shorter than 8
  characters, or one with `$` unless `raw` is true. Such an entry is blocked
  (`conflict.masked`) before anything is written. GitLab may refuse other characters
  too, and then the change fails.

## Hidden variables

`hidden: true` creates a variable whose value GitLab never gives back. It is
masked too. GitLab decides this only at creation. To change it, remove the
variable in one run and declare it again in another. Asking for it on an existing
variable is `conflict.hidden`. On GitLab older than 18.0.0, or of a version that
cannot be read, creating one is `unavailable.setting`. Its value cannot be compared, so it is written when
the variable is created, or with `--rotate-secrets`.

See [secrets](../guides/secrets.md).
