---
title: Private certificate authority
description: Make Kitsuform trust a GitLab instance whose certificate comes from a private authority.
---

Kitsuform runs on Node.js. When the certificate of your instance comes from a
private authority, set the Node.js variable `NODE_EXTRA_CA_CERTS` to a file with
that authority's certificate in PEM format. Node.js reads it when it starts and
trusts it in addition to its built-in authorities.

<!-- tabs -->

#### macOS and Linux

```bash
export NODE_EXTRA_CA_CERTS=/path/to/company-ca.pem
kitsuform inspect instance --host https://gitlab.example.com
```

#### PowerShell

```powershell
$env:NODE_EXTRA_CA_CERTS = 'C:\path\to\company-ca.pem'
kitsuform inspect instance --host https://gitlab.example.com
```

<!-- /tabs -->

Without it, the run stops with `gitlab.unavailable` and exit code 5.

Set the variable in the environment before Kitsuform starts. It cannot be set in
the policy file.

## In GitLab CI/CD

An instance or a package registry with its own certificate authority needs
`NODE_EXTRA_CA_CERTS`, the path of a PEM file that the job can read. GitLab gives
the one of the instance in `CI_SERVER_TLS_CA_FILE` when the runner is configured
with it:

```yaml
kitsuform-plan:
  variables:
    NODE_EXTRA_CA_CERTS: $CI_SERVER_TLS_CA_FILE
```

Set the same variable in the apply jobs. The
[plan component](run-in-ci.md#plan-in-merge-requests) passes it, and the `cafile`
of npm, to its install step.

Do not turn certificate verification off. A token travels on this connection.
