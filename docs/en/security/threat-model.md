---
title: Threat model
description: What Kitsuform protects, whom it trusts, what it refuses and what it does not cover.
---

## What is protected

- The token Kitsuform runs with.
- The secrets the policy names: values of CI/CD variables, and tokens and addresses of webhooks.
- The configuration of the groups: changes nobody reviewed, and losses that cannot be undone.

## Who is trusted

- **The person or job that runs Kitsuform**, and its machine. The token and the secrets are in
  the environment.
- **Whoever writes the policy that is applied.** The policy decides where secrets go: it can
  name any environment variable of the run, other than the two of the token, as the value of a
  variable, as the token of a webhook of its choice or as the address of one.
- **The GitLab instance** the address points to. It receives the token.

Names, descriptions and other texts that GitLab returns are not trusted.

## What Kitsuform refuses

| Area | Refused |
| --- | --- |
| Policy | Unknown keys and values, a GitLab token written in it, a secret written in clear, a private key, a URL with a user or a password, an import outside its directory, a `value_from`, `url_from` or `token_from` that names the token. |
| Address | Redirects, a next page on another origin, a path that would reach another address, a policy that names another host. |
| Output | Control and invisible characters are written as escapes. The token and the values read from the environment are replaced with `[redacted]` in free text. |
| Errors | What GitLab answers about variables, webhooks and deploy keys is not quoted. |
| Answers | A description that is not that of a role is not read as one; a user search that answers with another user; a protection without its lists is not compared. |
| Writing | An entry whose shown state, or what identifies it, changed since it was shown; anything in a group or project that moved; a saved plan that no longer matches. |
| Scope | The value of a new variable of a group with an environment scope is not sent until GitLab shows that scope, unless it says it is Community Edition. |
| Losses | Destructive changes without their flag or confirmation; removals when another change of their family failed. |

## What is not covered

- A secret that somebody wrote in a description, a name or a title in GitLab or in the policy is
  shown and saved, unless it is also a value the run reads from the environment.
- A value shorter than 4 characters is not replaced in output. Kitsuform does not put it there,
  but another text may hold it. One shorter than 8 characters is too short to be hidden safely.
- Replacing a value that can be guessed can confirm the guess.
- What a plan does not show is not checked before writing. A saved plan holds no value. It
  holds the ids of the users and groups that protected branches, tags, approval rules and
  environments name, and the fingerprints of the deploy keys of branch rules. Names in other
  changes are compared as they are written.
- The groups an approval rule keeps because the policy leaves out `groups` are sent back without
  checking that they still reach the project.
- A webhook address that is itself a secret is kept out of the policy only with
  [`url_from`](../reference/webhooks.md#addresses-that-are-secrets). Whoever can read the webhooks
  of a group or project in GitLab sees the address.
- A value that changes in the environment between `plan` and `apply` is written as it is then.
- A change made in GitLab between the check just before a write and the write itself is
  overwritten.
- The value of a hidden variable and the token of a webhook cannot be checked afterwards.
- A run that is killed between creating a scoped variable of a group and writing its value
  leaves a placeholder. The next plan shows a different value, but not for a hidden variable:
  remove it, or run with `--rotate-secrets`.
- The shown form of a webhook URL hides what does not look like an ordinary word. A secret made
  of lowercase words would be shown.
- Kitsuform does not look for secrets in repositories, pipelines or job logs.
- The saved plan and the artifact of a plan hold names and settings of private projects. Keep
  them as private as the projects.

See [run in GitLab CI/CD](../guides/run-in-ci.md) for which token each job may receive.
