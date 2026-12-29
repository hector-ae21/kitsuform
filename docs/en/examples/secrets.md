---
title: Variables, webhooks and deploy keys
description: CI/CD variables, a webhook and a deploy key without a secret in the file.
nav: Variables, webhooks and keys
---

*Available since 0.4.0.*

## Configuration

```yaml title="kitsuform.yml" file="_examples/secrets/kitsuform.yml"
version: 1
groups:
  example-group:
    variables:
      - key: REGISTRY_USER
        value_from: EXAMPLE_REGISTRY_USER
    defaults:
      variables:
        - key: DEPLOY_TOKEN
          environment: production
          value_from: EXAMPLE_DEPLOY_TOKEN
          masked: true
          protected: true
          raw: true
        - key: LEGACY_KEY
          state: absent
      webhooks:
        - url: https://ci.example.com/hook
          events: [push, merge_requests]
          token_from: EXAMPLE_HOOK_TOKEN
          ssl_verification: true
      deploy_keys:
        - title: release
          key: "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl release@example.com"
          can_push: true
      protected_branches:
        - name: main
          push: no one
          merge: maintainers
          deploy_keys: [release]
```

## Run it

Set the environment variables where Kitsuform runs: `EXAMPLE_REGISTRY_USER`,
`EXAMPLE_DEPLOY_TOKEN` and `EXAMPLE_HOOK_TOKEN`.

```console
kitsuform plan
```

Without them, use `kitsuform plan --allow-missing-values`. Replace the public key
with your own. The group variable needs the `Owner` role.
