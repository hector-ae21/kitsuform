---
title: Create a token
description: Which GitLab token Kitsuform needs, with which role and scope, and how to pass it.
---

Use a group access token with the `Maintainer` role. It covers the group and its
subgroups.

| You want to | Scope | Role |
| --- | --- | --- |
| Read: `plan`, `audit`, `init`, `inspect instance` | `read_api` | `Maintainer` |
| Change project settings with `apply` | `api` | `Maintainer` |
| Change group settings, members, shares or variables of a group | `api` | `Owner` |

Set the token in `KITSUFORM_TOKEN`, or else `GITLAB_TOKEN`.

<!-- tabs -->

#### macOS and Linux

```bash
read -rs KITSUFORM_TOKEN
export KITSUFORM_TOKEN
```

#### PowerShell

`-MaskInput` needs [PowerShell 7.1 or newer](https://learn.microsoft.com/powershell/module/microsoft.powershell.utility/read-host).

```powershell
$env:KITSUFORM_TOKEN = Read-Host -MaskInput
```

<!-- /tabs -->

Check what the token is:

```console
kitsuform inspect instance
```

It shows the version and edition of GitLab, and the name, kind, scopes and expiry
of the token.

Do not write the token in the policy file or on the command line. Kitsuform reads
it only from the environment and never prints it.

See [tokens](../security/tokens.md) for what each role can read.

Next, [write the first policy](first-policy.md).
