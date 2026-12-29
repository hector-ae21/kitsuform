---
title: Grupos y miembros
description: Declara los ajustes, los miembros directos y los grupos compartidos de un grupo y sus subgrupos.
---

*Disponible desde 0.3.0.*

Un grupo declarado puede decir cómo deben ser el propio grupo y cualquier
subgrupo: sus ajustes, sus miembros directos y los grupos con los que se comparte.
Los proyectos toman miembros y grupos compartidos de `defaults`, de su tipo y de
su entrada.

```yaml title="kitsuform.yml"
version: 1
groups:
  my-company:
    settings:
      visibility: private
      two_factor:
        required: true
      default_branch_protection:
        push: no one
        merge: maintainers
    members:
      ana: owner
      luis: { level: developer, expires: 2030-03-01 }
    shared_with:
      security/reviewers: reporter
    subgroups:
      platform:
        members:
          marta: maintainer
    defaults:
      members:
        ci-reader: reporter
```

Un subgrupo se nombra por su ruta por debajo del grupo, como `platform` o
`platform/tools`. Declarar un subgrupo que no existe es un error. Lo que no
declaras no se gestiona.

<a id="use-an-owner-token"></a>
## Usa un token de Owner

Cambiar los ajustes, los miembros o los grupos compartidos de un grupo exige el
rol `Owner`.

<a id="choose-a-members-mode"></a>
## Elige un modo de miembros

- `additive`, el predeterminado, deja los miembros que no nombras.
- `exact` les quita el acceso directo. Solo se aplica donde se escribe un mapa
  `members`.

Las bajas son `destructive`. Las reglas completas están en
[miembros y grupos compartidos](../reference/members-and-sharing.md), y todas las
claves de `settings`, en [ajustes de grupo](../reference/group-settings.md).

`--project` y `--type` solo afectan a proyectos: con cualquiera de las dos no se
compara ni se cambia ningún grupo ni subgrupo.
