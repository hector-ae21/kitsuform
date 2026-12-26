# Variables, webhooks and deploy keys

No secret is written in the policy. The file names the environment variable that holds it, where
Kitsuform runs, and Kitsuform sends what it finds there to GitLab as the value of a variable, or
as the token of a webhook, which GitLab sends to the address of the webhook. No command prints,
saves or puts in an error the value of a variable or the token of a webhook.

The three families are lists. Each identifies its entries in its own way and leaves alone
everything it does not name. A key left out of an entry is not managed.

## CI/CD variables

For a group, a declared subgroup, and the projects through `defaults`, `types` and `projects`.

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

An entry is the variable with that `key` and that `environment` scope (`*` when absent).

- **The value** is read from the environment variable `value_from` names, and compared with what
  GitLab holds. The plan says `"value": "differs"`, and nothing else about it. A new variable
  says `"value": "set"`. Spaces and line ends are kept, also at the end of a file. The plan also
  shows `value_from`, so that a change of source is seen.
- Without `value_from` only the attributes are managed. A new variable then cannot be made.
- A missing or empty environment variable blocks the entry (`missing.value`), unless
  `allow_empty: true`, which then writes an empty value.
- `value_from` cannot name `KITSUFORM_TOKEN` or `GITLAB_TOKEN`, in any case of letters.
- A name in `value_from` or `token_from` that is not written in capitals, digits and `_` may be a
  secret written by mistake: it is shown as `not shown`.
- **Writing over a value is `destructive`**: GitLab does not keep the one it replaces. It needs
  `--allow-destructive`, or the path of the group typed. So does a removal.
- Taking off `masked` or `protected` is `sensitive`. So is a new variable whose environment scope
  covers one the key already has.
- GitLab does not mask a value with spaces or several lines, one shorter than 8 characters, or
  one with `$` unless `raw` is true. Such an entry is blocked (`conflict.masked`) before anything
  is written. GitLab may refuse other characters too, and then the change fails.

### Hidden variables

`hidden: true` creates a variable whose value GitLab never gives back. It is masked too.

- GitLab decides this only at creation. To change it, remove the variable in one run and declare
  it again in another. An entry that asks for it on an existing variable is `conflict.hidden`.
- Its value cannot be compared, so it is written when the variable is created, or with
  `--rotate-secrets`. Otherwise a change of the value in the environment is not noticed.

## Webhooks

For projects, and for groups on the paid tiers of GitLab. On Community Edition the webhooks of a
group are blocked (`unavailable.setting`).

```yaml
webhooks:
  - url: https://ci.example.com/hook
    events: [push, merge_requests]
    token_from: ACME_HOOK_TOKEN
```

A webhook is the one with exactly this `url`; Kitsuform never changes the URL of one. A URL with
a user or a password is refused. `events` lists every event that sends it, and the others are
turned off.

- **What is shown** of a URL is its origin and the parts of its path that are ordinary words in
  lowercase (or `v1`, `v2` and so on). Every other part is `...`, the query is `?...` and the
  fragment `#...`. Webhooks that look the same once shown are told apart by their id in GitLab.
  A secret made of lowercase words would be shown: do not use one.
- The same URL declared twice, or held twice by GitLab, is `conflict.duplicate`.
- **The token** comes from `token_from`. GitLab only says whether there is one, so it is written
  when the webhook is created, when it has none, or with `--rotate-secrets`. Writing over one is
  `destructive`, and the first one of an existing webhook is `sensitive`. When GitLab does not
  say whether there is one, it is only written with `--rotate-secrets`, as `destructive`.
- A webhook address that is itself a secret has to be written in the policy. There is no other
  way yet, so do not manage such a webhook with Kitsuform.
- A new webhook is `sensitive`, because it sends data out. So is a change that adds events,
  changes the branch filter, or leaves it sent over `http` or without `ssl_verification`.
- GitLab limits how often webhooks are created. Kitsuform waits as long as GitLab asks, at most
  60 seconds, and says so on standard error.

## Deploy keys

For projects.

```yaml
deploy_keys:
  - { title: ci, key: "ssh-ed25519 AAAA... ci@example.com", can_push: false }
  - { key: "ssh-ed25519 BBBB...", state: absent }
```

An entry is the key with this SHA-256 fingerprint. The public key is not a secret. A private key
is refused, without being repeated.

- GitLab shares the title of a key between all the projects that have it, so it is only written
  when the key is added. Another title is `conflict.shared-title`. Adding a key that GitLab
  already has keeps its old title, and the change then fails saying which.
- GitLab refuses a key it holds with another comment: write it as it was first added.
- `can_push: true` is `sensitive` when it is newly granted. A removal is `destructive`.
- `protected_branches` may name a key that the same run adds. Keys are added before the rules,
  and write access is taken and keys are removed after them. A key that a rule of the policy
  still names is not removed. To replace a key, declare the new one with the same title and the
  old one `state: absent`.

## Rotating

```bash
kitsuform plan --rotate-secrets
kitsuform apply --rotate-secrets --allow-destructive
```

`--rotate-secrets` also writes every declared hidden value and webhook token. Values that can be
read are compared anyway, and need no flag. When GitLab does not answer such a write, the change
is `failed`, because nothing can tell whether it happened: run it again.

## Planning without the secrets

```bash
kitsuform plan --allow-missing-values
```

A value whose environment variable is absent is not compared and does not block its entry. An
entry that differs only in what cannot be known is not a change. One that would be created, or
whose attributes differ, is shown with `"value": "not compared"`, or `"token"` for a webhook.
The run says how many values were not compared. An empty variable is not absent. The option
cannot be used with `--out`, and `apply` does not accept it.

## What is hidden in output

The values that `value_from` and `token_from` name in the entries that apply to the run, if they
have at least 4 characters, are replaced with `[redacted]` in free text: messages, notes, names
and the values of a change. A value such as `main` is therefore hidden in every such text. Fields
that a program reads, such as `action`, `risk`, `code` and `status`, are never changed. An `id`
or `key` that contains a value is redacted too, and ids that would become equal end in `~2`,
`~3` and so on.

A value shorter than 8 characters is too short to be hidden safely, and the run says so. Hiding a
value that can be guessed can confirm it: whoever sees `[redacted]` where they wrote a guess
learns that the guess was right.

A plan in which GitLab or the policy holds such a value, in a description for instance, is not
saved. In the errors of requests about variables, webhooks and deploy keys, what GitLab says is
not quoted. When the policy does not load, only the token is known and hidden.

A saved plan holds no value. If the environment variable changes between `plan` and `apply`, the
new value is the one written, and Kitsuform cannot notice.

`init` does not write variables, webhooks or deploy keys.
