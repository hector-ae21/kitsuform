---
title: Security
description: What Kitsuform promises, where the token goes and how to report a vulnerability.
nav: Security overview
---

- Only `apply` changes GitLab. A command that only reads never sends anything but
  `GET` requests.
- The policy file cannot choose where the token is sent.
- The token, and the secrets GitLab returns as such, never appear in any output or
  saved file. A secret that somebody wrote into a description or another text is
  part of that text.
- Text that comes from GitLab cannot change what the terminal shows.

Read the [threat model](threat-model.md) and [tokens](tokens.md).

## Report a vulnerability

Do not open a public issue. Use GitHub's
[private vulnerability reporting](https://github.com/hector-ae21/kitsuform/security/advisories/new).

The latest `1.x` version gets fixes, from the branch `v1.x`; `0.x` gets none.
