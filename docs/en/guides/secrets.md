---
title: Secrets
description: Manage CI/CD variables and webhook addresses and tokens without writing a secret in the policy.
---

*Available since 0.4.0.*

> [!CAUTION]
> **Security: scoped group variables created by 0.4.0 and 0.5.0**
>
> On GitLab Enterprise Edition without a Premium license, which includes the
> Free tier, those versions created a CI/CD variable of a group that had an
> environment scope, and GitLab stored it for every environment (`*`). The run
> reported it as failed, and the variable stayed.
> [Check your groups](../releases/upgrading.md#check-the-scoped-variables-of-your-groups).

No secret is written in the policy. The file names the environment variable that
holds it, where Kitsuform runs. Kitsuform sends what it finds there to GitLab as
the value of a variable, or as the address or the token of a webhook. GitLab sends
the token to the address of the webhook. No command prints, saves or puts in an
error the value of a variable, the token of a webhook or an address read from the
environment.

```yaml title="kitsuform.yml"
version: 1
groups:
  my-company:
    defaults:
      variables:
        - key: DEPLOY_TOKEN
          environment: production
          value_from: ACME_DEPLOY_TOKEN
          masked: true
          protected: true
          raw: true
      webhooks:
        - url: https://ci.example.com/hook
          events: [push, merge_requests]
          token_from: ACME_HOOK_TOKEN
```

```console
ACME_DEPLOY_TOKEN=... ACME_HOOK_TOKEN=... kitsuform plan
```

## CI/CD variables

They are declared for a group, a declared subgroup, and projects.

An environment scope on a variable of a group needs GitLab Premium on Enterprise Edition: without
it GitLab gives the variable to every environment, so creating one is `unavailable.setting`. The
same applies where the edition of GitLab cannot be read.

From GitLab 19.6 the instance says its plan, and `free`, which is no license, blocks the entry.
Where it names no plan, as before 19.6 and on GitLab.com, the entry is blocked when GitLab refuses
the webhooks of the group. GitLab can answer for those without a license, so that is only a hint.
Unless GitLab says it is Community Edition, a new variable of a group with an `environment` is
therefore also made in two steps: it is created with a random placeholder, and
the value is sent only when GitLab shows the scope that was asked for.

- With a wider scope the placeholder is deleted and the change fails. The value was never sent.
- If the creation gets no readable answer, the value is not sent either. Kitsuform looks for the
  key at the scope and at `*`, deletes what it can tell is the placeholder, and names the rest
  for you to remove.
- If the value cannot be written, the placeholder is deleted, so the next run creates the
  variable again. If it cannot be deleted either, remove it, or run with `--rotate-secrets`.
- A placeholder is not deleted when the group also holds the key under another scope, or when
  that cannot be read, so that no other variable is deleted in its place. The run names it.

On GitLab older than 18.0.0, or of a version that cannot be read, creating a
hidden variable is `unavailable.setting`: it could be stored unmasked.

## An address that is a secret

*Available since 1.1.0.*

Some receivers, such as chat webhooks, put the credential in the address. Write
`url_from` in place of `url`, with the name of the environment variable that holds
the address:

```yaml title="kitsuform.yml"
version: 1
groups:
  my-company:
    defaults:
      webhooks:
        - url_from: ACME_CHAT_HOOK_URL
          events: [pipelines]
```

Set `ACME_CHAT_HOOK_URL` where Kitsuform runs, in GitLab CI/CD as a masked and
protected variable, then run `kitsuform plan`. Reports show the name of the
variable and nothing of the address. When you change the value, the plan creates a
new webhook and leaves the former one in GitLab. See
[addresses that are secrets](../reference/webhooks.md#addresses-that-are-secrets).

## Plan without the secrets

```console
kitsuform plan --allow-missing-values
```

A value whose environment variable is absent is not compared and does not block
its entry. A webhook whose `url_from` variable is absent is not compared at all: it
is not part of the plan, whether it would be created, changed or removed, and a
`webhooks.not-compared` warning says so for each one. An entry that differs only in
what cannot be known is not a change. One that would be created, or whose
attributes differ, is shown with `"value": "not compared"`, or `"token"` for a
webhook. The run says how many values were not compared. An empty variable is not absent. The option cannot be used with
`--out`, and `apply` does not accept it.

## Rotate what cannot be compared

GitLab does not give back the value of a hidden variable or the token of a
webhook. To write them again:

```console
kitsuform plan --rotate-secrets
kitsuform apply --rotate-secrets --allow-destructive
```

Values that can be read are compared anyway and need no flag. When GitLab does not
answer such a write, the change is `failed`, because nothing can tell whether it
happened: run it again.

## What is hidden in output

The values that `value_from`, `url_from` and `token_from` name, if they have at
least 4 characters, are replaced with `[redacted]` in free text, also in their
URL-encoded and JSON-escaped forms. `plan`, `apply` and `audit` take them from
every group and project of the policy, before asking GitLab anything, and
`inspect config` from the one it shows. Of an address from `url_from`, the
normalized form, the path with the query (when at least 8 characters long) and the
forms with lowercase percent-encoding are removed too. A value such as `main` is
therefore hidden in every such text. Fields that a program reads, such as
`action`, `risk`, `code` and `status`, are never changed. An `id` or `key` that
contains a value is redacted too, and ids that would become equal end in `~2`,
`~3` and so on.

A value shorter than 8 characters is too short to be hidden safely, and the run
says so. Hiding a value that can be guessed can confirm the guess.

A plan in which GitLab or the policy holds such a value, in a description for
instance, is not saved. A saved plan holds no value. If the environment variable
changes between `plan` and `apply`, the new value is the one written, and Kitsuform
cannot notice. In the errors of requests about variables, webhooks and deploy keys,
what GitLab says is not quoted. When the policy does not load, only the token is
known and hidden.

The keys are in [CI/CD variables](../reference/variables.md),
[webhooks](../reference/webhooks.md) and
[deploy keys](../reference/deploy-keys.md).
