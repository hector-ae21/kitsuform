---
title: Variables, webhooks y claves de despliegue
description: Variables de CI/CD, un webhook y una clave de despliegue sin secretos en el fichero.
nav: Variables, webhooks y claves
---

*Disponible desde 0.4.0.*

<a id="configuration"></a>
## Configuración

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

<a id="run-it"></a>
## Ejecutarlo

Define las variables de entorno donde se ejecute Kitsuform:
`EXAMPLE_REGISTRY_USER`, `EXAMPLE_DEPLOY_TOKEN` y `EXAMPLE_HOOK_TOKEN`.

```console
kitsuform plan
```

Sin ellas, usa `kitsuform plan --allow-missing-values`. Sustituye la clave pública
por la tuya. La variable de grupo necesita el rol `Owner`.
