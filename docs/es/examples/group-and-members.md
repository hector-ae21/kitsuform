---
title: Grupo y miembros
description: Ajustes de grupo, miembros directos, grupos compartidos y un subgrupo.
---

*Disponible desde 0.3.0.* Necesita un token con el rol `Owner`.

<a id="configuration"></a>
## Configuración

```yaml title="kitsuform.yml" file="_examples/group-and-members/kitsuform.yml"
version: 1
groups:
  example-group:
    settings:
      visibility: private
      request_access: false
      project_creation: maintainer
      subgroup_creation: owner
      two_factor:
        required: true
        grace_period: 48
      default_branch_protection:
        push: no one
        merge: maintainers
        allow_force_push: false
    members:
      alex: owner
      sam: { level: developer, expires: 2030-12-31 }
    members_mode: additive
    shared_with:
      example-security/reviewers: reporter
    subgroups:
      platform:
        settings:
          description: Shared services
        members:
          robin: maintainer
    defaults:
      members:
        ci-reader: reporter
```

<a id="before-you-apply"></a>
## Antes de aplicar

- Los miembros, el grupo compartido y el subgrupo deben existir.
- `members_mode: additive` deja los miembros que no nombras. `exact` les quitaría
  el acceso directo.
- Añade el usuario del token a los owners si cambias a `exact`.
