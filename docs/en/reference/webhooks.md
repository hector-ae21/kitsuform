---
title: Webhooks
description: Keys of webhooks, addresses and tokens read from the environment and what is shown of a URL.
---

*Available since 0.4.0.*

`webhooks` is a list for projects, and for groups on the paid tiers of GitLab. On
Community Edition, and on an instance that says it has no license, the webhooks of
a group are blocked (`unavailable.setting`). A later layer replaces the list
whole.

```yaml
webhooks:
  - url: https://ci.example.com/hook
    events: [push, merge_requests]
    token_from: ACME_HOOK_TOKEN
```

## Keys

<!-- keys:webhooks:start -->
| Key | Values | Meaning |
| --- | --- | --- |
| `url` | text | The exact address, which identifies the webhook. An entry has exactly one of `url` and `url_from`. |
| `url_from` | text | Environment variable that holds the address, for one that is itself a secret. An entry has exactly one of `url` and `url_from`. Available since 1.1.0. |
| `events` | list of `push`, `tag_push`, `merge_requests`, `issues`, `confidential_issues`, `notes`, `confidential_notes`, `pipelines`, `jobs`, `wiki_pages`, `deployments`, `feature_flags`, `releases`, `milestones`, `emoji`, `access_tokens` | The events that send it. A new webhook defaults to `push`. |
| `branch_filter` | text | Branches whose push events are sent. |
| `ssl_verification` | `true`, `false` | Verify the certificate of the receiver. |
| `token_from` | text | Environment variable that holds the secret token. |
| `state` | `present`, `absent` | `absent` removes it. Default `present`. |
<!-- keys:webhooks:end -->

## Behavior

A webhook is the one with exactly this address; Kitsuform never changes the
address of one. An entry has exactly one of `url` and `url_from`. A URL with a
user or a password is refused. `events` lists every event that sends it, and the
others are turned off.

- **What is shown** of a URL is its origin and the parts of its path that are
  ordinary words in lowercase (or `v1`, `v2` and so on). Every other part is
  `...`, the query is `?...` and the fragment `#...`. A secret made of lowercase
  words would be shown: do not use one. Webhooks that look the same once shown are
  told apart by their id in GitLab.
- An address declared twice with exactly the same text, through `url` or
  `url_from`, or held twice by GitLab, is `conflict.duplicate`.
- The token comes from `token_from`. GitLab only says whether there is one, so it
  is written when the webhook is created, when it has none, or with
  `--rotate-secrets`. Writing over one is `destructive`, and the first one of an
  existing webhook is `sensitive`. GitLab before 19.0 does not say, so a token
  removed by hand is not noticed there. When GitLab does not say whether there is
  one, it is only written with `--rotate-secrets`, as `destructive`.
- `milestones` needs GitLab 18.2 for a project and 18.3 for a group. Before that,
  a webhook that asks for it is `unavailable.setting` and nothing of it is written.
- An address that is itself a secret is not written in the policy. See
  [addresses that are secrets](#addresses-that-are-secrets).
- A new webhook is `sensitive`, because it sends data out. So is a change that
  adds events, changes the branch filter, or leaves it sent over `http` or without
  `ssl_verification`.
- GitLab limits how often webhooks are created. Kitsuform waits as long as GitLab
  asks, at most 60 seconds, and says so on standard error.

## Addresses that are secrets

*Available since 1.1.0.*

Some receivers, such as chat webhooks, put the credential in the address.
`url_from` names the environment variable that holds it, where Kitsuform runs:

```yaml
webhooks:
  - url_from: ACME_CHAT_HOOK_URL
    events: [pipelines]
```

- Reports, saved plans, ids and errors show the name of the variable in place of
  the address. Not even its origin is shown. A name that is not written in
  capitals, digits and `_` may be a secret written by mistake: it is shown as
  `not shown`.
- The value has to be an address that `url` would accept. When the variable is
  missing, empty or holds anything else, the entry is `missing.value`, also with
  `state: absent`.
- **The address is the only thing that identifies the webhook.** When the value of
  the variable changes, the webhook with the former address is no longer
  recognized: the plan creates a new one and leaves the old one in GitLab. To
  remove the old one, keep its address in a second variable and declare it with
  `state: absent`, or delete it by hand.
- With `--allow-missing-values`, an entry whose variable is absent is left out of
  the plan. It counts as one value that was not compared, and a
  `webhooks.not-compared` [warning](codes.md#warnings) names the webhook, its
  group or project, its state, events and `ssl_verification`, never its address.
- A change of a webhook whose address is sent over plain `http` says so in its
  note.
- A saved plan does not hold the address either. `apply --plan` plans again with
  the value the variable has then: a new webhook is created at that address, and
  a plan that changed or removed a webhook which that address no longer
  identifies is refused.

Whoever can read the webhooks of a group or project in GitLab sees the address.
