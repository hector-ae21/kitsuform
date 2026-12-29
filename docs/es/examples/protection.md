---
title: Ramas, etiquetas y labels
description: Ramas protegidas, etiquetas protegidas y labels para todos los proyectos.
---

*Disponible desde 0.2.0.*

<a id="configuration"></a>
## Configuración

```yaml title="kitsuform.yml" file="_examples/protection/kitsuform.yml"
version: 1
groups:
  example-group:
    defaults:
      protected_branches:
        - name: main
          push: no one
          merge: maintainers
          allow_force_push: false
        - name: release/*
          push: maintainers
          merge: maintainers
      protected_tags:
        - name: v*
          create: maintainers
      labels:
        - name: defect
          color: "#d9534f"
          description: Something is broken
          renamed_from: bug
        - name: feature
          color: "#428bca"
        - name: obsolete
          state: absent
```

<a id="before-you-apply"></a>
## Antes de aplicar

- `bug` se renombra a `defect` y se mantiene en sus incidencias y merge requests.
- `obsolete` se borra. Es `destructive`: GitLab la quita de las incidencias y merge
  requests. `apply` te pide que escribas la ruta del grupo.
- Restringir quién puede hacer push o merge es seguro. Ampliarlo se marca como
  `sensitive`.
