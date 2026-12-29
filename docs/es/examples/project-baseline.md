---
title: Base de proyecto
description: Valores por defecto, tipos de proyecto, valores por proyecto y reglas de auditoría.
nav: Base de proyectos
---

Los valores por defecto se aplican a todos los proyectos. Un tipo añade o quita
ajustes, y la entrada de un proyecto tiene la última palabra.

<a id="configuration"></a>
## Configuración

```yaml title="kitsuform.yml" file="_examples/project-baseline/kitsuform.yml"
version: 1
groups:
  example-group:
    audit:
      require_description: true
      require_topics: true
      require_type: true
      max_topics: 8
    exclude: [sandbox/**]
    defaults:
      general:
        visibility: private
      features:
        wiki: disabled
        snippets: disabled
      merge:
        method: ff
        squash: default_on
        delete_source_branch: true
        pipelines_must_succeed: true
        threads_must_be_resolved: true
    types:
      service:
        ci:
          timeout: 3600
          auto_cancel_pending_pipelines: true
      documentation:
        features:
          wiki: enabled
        merge:
          pipelines_must_succeed: null
    projects:
      platform/api:
        type: service
      platform/handbook:
        type: documentation
      platform/experiment:
        manage: false
```

<a id="what-it-does"></a>
## Qué hace

- Los proyectos `documentation` conservan la wiki y no exigen una pipeline
  correcta: `null` deja de gestionar ese ajuste.
- `platform/experiment` se deja como está.
- `kitsuform audit` informa de los proyectos sin descripción, topics o tipo, o con
  más de ocho topics.

Todos los proyectos bajo `projects` deben existir en el grupo. Sustituye las rutas
por las tuyas.
