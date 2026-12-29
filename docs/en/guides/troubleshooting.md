---
title: Troubleshooting
description: Common messages of Kitsuform, what they mean and what to do.
---

Each failure has a code. With `--format json` it is in the output; the
[codes reference](../reference/codes.md) lists them all.

## The token is refused

| Symptom | What to do |
| --- | --- |
| `No token` | Set `KITSUFORM_TOKEN` or `GITLAB_TOKEN`. |
| `The token can only read` | `apply` needs the `api` scope. |
| `GitLab rejected the token` | Check that it is valid, not expired and for this instance. |
| `not found, or the token cannot see it` | Check the path of the group and the role of the token. |

Run `kitsuform inspect instance` to see the token Kitsuform uses.

## Many settings are blocked

`unavailable.setting` means GitLab did not return the setting. Most often the role
of the token is too low: use `Maintainer`. Otherwise the edition, tier or version
of GitLab lacks it. Guest, Reporter and Developer tokens do not get the settings
under `ci`.

## Premium families are blocked

Push rules, approvals and protected environments need GitLab Premium. When the
instance has it, the role of the token may be too low (use `Maintainer`), or the
feature is off in the project. See
[approvals and environments](approvals-and-environments.md).

## The policy does not load

`config.invalid` lists every problem with file and line. Unknown keys, wrong
values, duplicate keys and undefined types are errors. So is anything that looks
like a GitLab token.

`config.unknown-project` means the file declares a project that the group does not
have. Fix the path, or check that the token can see it.

`config.host-mismatch` means the `host` of the file is not the address of the run.
If the file is right, pass `--host`.

## A saved plan is refused

A saved plan is refused when it expired, or when the version of Kitsuform, the
instance, the user of the token, the policy or what GitLab holds changed. Make a
new one with `plan --out`.

## Nothing is applied without a terminal

`apply` asks before it writes. Without a terminal, pass `--yes`. Destructive
changes also need `--allow-destructive`.

## The connection fails

`gitlab.unavailable` means GitLab could not be reached or failed. Check the
address, the network and, for a private authority,
[`NODE_EXTRA_CA_CERTS`](private-certificate-authority.md).

`gitlab.rate-limit` means GitLab is limiting requests. Wait, or lower
`--concurrency`.
