---
title: Aprobaciones y entornos
description: Declara reglas de push, aprobaciones y entornos protegidos de GitLab Premium y lee lo que GitLab rechaza.
---

*Disponible desde 0.5.0.*

> [!WARNING]
> **GitLab Premium, sin probar en Premium**
>
> Estas funciones necesitan GitLab Premium. Se desarrollaron con la referencia de
> la API de GitLab 19.7 y se probaron en GitLab EE 19.7 sin licencia y contra un
> sustituto local de los endpoints Premium, no en Premium.

Se declaran para proyectos en `defaults`, `types` y `projects`. Usa un token con
el rol `Maintainer`.

```yaml title="kitsuform.yml"
version: 1
groups:
  my-company:
    defaults:
      push_rules:
        prevent_secrets: true
        max_file_size: 50
      approvals:
        reset_on_push: true
        author_approval: false
      approval_rules:
        - name: Anyone
          any: true
          required: 1
```

<a id="start-with-a-plan"></a>
## Empieza con un plan

```console
kitsuform plan
```

Una familia que GitLab rechaza o no tiene queda bloqueada
(`unavailable.setting`), con una entrada por familia y proyecto, y la ejecución
termina con el código de salida 4. Las demás familias siguen. El motivo distingue
una licencia insuficiente de un rol quizá demasiado bajo cuando la instancia
declara su plan. Una instancia que dice no tener licencia (plan `free`, desde
GitLab 19.6) las bloquea antes de escribir.

<a id="read-what-loosens"></a>
## Lee lo que relaja la protección

Desactivar una comprobación, pedir menos aprobaciones, menos ramas, más
aprobadores, permitir desplegar a más personas y las bajas se marcan como
`sensitive`.

<a id="the-keys"></a>
## Las claves

- [Reglas de push](../reference/push-rules.md)
- [Ajustes y reglas de aprobación](../reference/approvals.md)
- [Entornos protegidos](../reference/protected-environments.md)
- [Usuarios y grupos en ramas y etiquetas protegidas](../reference/protected-branches-and-tags.md#users-and-groups)

Hay una política completa en [el ejemplo](../examples/approvals.md).
