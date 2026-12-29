---
title: Aprobaciones y entornos
description: Reglas de push, reglas de aprobación, entornos protegidos y usuarios en ramas protegidas.
---

*Disponible desde 0.5.0.* Necesita GitLab Premium. Estas familias se probaron en
GitLab EE 19.7 sin licencia y contra un sustituto local de los endpoints Premium,
no en Premium.

<a id="configuration"></a>
## Configuración

```yaml title="kitsuform.yml" file="_examples/approvals/kitsuform.yml"
version: 1
groups:
  example-group:
    defaults:
      push_rules:
        prevent_secrets: true
        member_check: true
        max_file_size: 50
      approvals:
        reset_on_push: true
        author_approval: false
        committer_approval: false
        overrides_per_merge_request: false
      protected_branches:
        - name: main
          push: no one
          merge: [{ level: maintainers }, { user: alex }]
      protected_tags:
        - name: v*
          create: [{ user: alex }]
      approval_rules:
        - name: Security
          required: 2
          users: [alex]
          groups: [example-security/reviewers]
          branches: [main]
        - name: Anyone
          any: true
          required: 1
      shared_with:
        example-release/managers: developer
      protected_environments:
        - name: production
          deploy: [{ level: maintainers }, { user: alex }]
          approvals: [{ group: example-release/managers, required: 1 }]
```

<a id="before-you-apply"></a>
## Antes de aplicar

- El usuario debe ser miembro de cada proyecto, y el grupo de seguridad debe estar
  por encima o invitado a él.
- El grupo de release se invita al proyecto con `shared_with`. El grupo de una
  regla o un entorno debe estar ya invitado, así que un compartido hecho en esta
  ejecución solo lo ve la siguiente.
- Ejecuta `kitsuform plan` y lee todas las entradas bloqueadas.
