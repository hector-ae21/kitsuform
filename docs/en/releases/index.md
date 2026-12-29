---
title: Releases
description: What each Kitsuform version brings, and the security notice for 0.4.0 and 0.5.0.
nav: Releases overview
---

This documentation covers every Kitsuform `1.x`, validated with `1.3.1`.

> [!CAUTION]
> **Security: scoped group variables created by 0.4.0 and 0.5.0**
>
> On GitLab Enterprise Edition without a Premium license, which includes the
> Free tier, those versions created a CI/CD variable of a group that had an
> environment scope, and GitLab stored it for every environment (`*`). The run
> reported it as failed, and the variable stayed.
> [Check your groups](upgrading.md#check-the-scoped-variables-of-your-groups).

## 1.x

| Version | Date | What it brings |
| --- | --- | --- |
| `1.3.1` | 2026-12-29 | The documentation moved to <https://docs.harrechea.dev/kitsuform/>, in English and Spanish, and the links of the package point there. |
| `1.3.0` | 2026-12-29 | Without arguments, `kitsuform` prints its help and exits 0. It exited 2 before, so a script that relied on that failure must check its arguments. |
| `1.2.2` | 2026-12-29 | A fix for the command line: when a reader closes the output early, as in `kitsuform --help` piped to `head -1`, no unhandled `write EPIPE` error is printed. The rest of the output is dropped and the command ends with its own exit code. |
| `1.2.1` | 2026-12-29 | A fix for the [Linux executables](../getting-started/install.md#linux-executables): those of 1.2.0 needed `libatomic`, which many systems do not have, and did not start there. Every executable is now built with Node.js 24.24.0. |
| `1.2.0` | 2026-12-29 | [Single executables](../getting-started/install.md) for Linux, macOS and Windows, on x64 and arm64, attached to the GitHub release and listed in its `SHA256SUMS`, and a container image for `linux/amd64` and `linux/arm64`. Its Linux executables needed `libatomic`. |
| `1.1.2` | 2026-12-28 | A fix for the [CI/CD component](../guides/run-in-ci.md): it installs by default the version it is published with. The one of 1.1.1 installed 1.1.0. |
| `1.1.1` | 2026-12-28 | A fix for the [library](../reference/api.md#plangroups): `planGroups` refuses a `concurrency` that is not a whole number from 1 to 16 with `usage.invalid-value`. With `0`, a negative number or `NaN` it never finished. |
| `1.1.0` | 2026-12-28 | [`url_from`](../reference/webhooks.md#addresses-that-are-secrets) reads the address of a webhook from the environment, with the warning `webhooks.not-compared`. Secrets are also redacted in their URL-encoded forms, and an address that starts with `HTTP://` counts as sent over `http`. `value_from`, `url_from` and `token_from` read only variables the environment has. |
| `1.0.1` | 2026-12-26 | The codes `run.unsupported-node` and `run.stale-build` are [documented](../reference/codes.md), `plan.schema.json` is attached to the GitHub release, and with `--format json` a run that cannot start now has `warnings`. |
| `1.0.0` | 2026-12-26 | The first stable version. [What stays the same in `1.x`](compatibility.md#what-stays-the-same-in-1x), GitLab 18.0 or newer, the security fix above, `warnings` in the JSON output, and [breaking changes](upgrading.md). |

## 0.x

`0.x` gets no more fixes: [upgrade to 1.0](upgrading.md). It only read GitLab at
first. `apply`, saved plans, protected branches, tags and labels arrived in `0.2.0`;
groups, members, sharing and `init` in `0.3.0`; variables, webhooks, deploy keys
and the CI/CD component in `0.4.0`; and the GitLab Premium families in `0.5.0`.
All of it is in `1.x`.

The [changelog](https://github.com/hector-ae21/kitsuform/blob/v1.3.1/CHANGELOG.md) has every change.

Run `kitsuform --version` to see which one you have.
