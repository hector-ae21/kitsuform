---
title: Ajustes y reglas de aprobación
description: Todas las claves de approvals y approval_rules, y a quién se puede nombrar en una regla.
nav: Aprobaciones
---

*Disponible desde 0.5.0.*

> [!WARNING]
> **GitLab Premium, sin probar en Premium**
>
> Estas funciones necesitan GitLab Premium. Se desarrollaron con la referencia de
> la API de GitLab 19.7 y se probaron en GitLab EE 19.7 sin licencia y contra un
> sustituto local de los endpoints Premium, no en Premium.

Ambos van en `defaults`, en un tipo o en una entrada de proyecto.

<a id="settings"></a>
## Ajustes

```yaml
approvals:
  reset_on_push: true
  author_approval: false
  committer_approval: false
  overrides_per_merge_request: false
```

Solo se comparan y escriben las claves declaradas. Los ajustes de aprobación existen
siempre: cuando GitLab no devuelve ninguno, el proyecto no se compara
(`gitlab.unreadable`). Cualquier ajuste que exija menos es `sensitive`.

`reset_code_owners` necesita `reset_on_push: false`. Una política que pone ambos a
`true` no se carga. Un grupo o la instancia pueden bloquear un ajuste de aprobación:
GitLab responde entonces con éxito sin cambiarlo, y el cambio queda `failed` con
`verify.mismatch`.

| Clave | Atributo de GitLab | Valores | Significado |
| --- | --- | --- | --- |
| `reset_on_push` | `reset_approvals_on_push` | `true`, `false` | Un push elimina las aprobaciones. |
| `author_approval` | `merge_requests_author_approval` | `true`, `false` | Los autores pueden aprobar. |
| `committer_approval` | `merge_requests_disable_committers_approval` | `true`, `false` | Los committers pueden aprobar. |
| `overrides_per_merge_request` | `disable_overriding_approvers_per_merge_request` | `true`, `false` | Se pueden cambiar los aprobadores en cada merge request. |
| `require_reauthentication` | `require_reauthentication_to_approve` | `true`, `false` | Aprobar pide iniciar sesión de nuevo. |
| `reset_code_owners` | `selective_code_owner_removals` | `true`, `false` | Un push elimina las aprobaciones de los code owners de lo que ha cambiado. Necesita reset_on_push desactivado. |

<a id="rules"></a>
## Reglas

```yaml
approval_rules:
  - name: Security
    required: 2
    users: [ana]
    groups: [my-company/security]
    branches: [main]
  - name: Anyone
    any: true
    required: 1
```

| Clave | Valores | Significado |
| --- | --- | --- |
| `name` | texto, máximo 1024 caracteres | Nombre de la regla. |
| `required` | de 0 a 100 | Aprobaciones necesarias. |
| `users` | lista de textos | Nombres de usuario de los miembros que pueden aprobar. |
| `groups` | lista de textos | Rutas completas de los grupos que pueden aprobar. |
| `branches` | `all protected`, o una lista de nombres de rama | Ramas protegidas a las que se aplica; una lista vacía es todas las ramas. |
| `any` | `true`, `false` | La única regla que puede cumplir cualquier usuario apto; no admite usuarios ni grupos. |
| `state` | `present`, `absent` | `absent` la quita. Por defecto, `present`. |

Una regla es la que tiene ese `name`. La lista deja como están las reglas que no
nombra, y una clave que no escribes conserva lo que tiene GitLab. `users` y `groups`
sustituyen a los de la regla.

- `any: true` es la única regla que puede cumplir cualquier usuario apto. Se la
  localiza por ser esa regla, se llame como se llame, y no admite usuarios ni
  grupos. Es `conflict.rule-type` cuando una regla normal ya tiene el nombre que le
  das.
- Una regla normal que pide aprobaciones necesita usuarios o grupos
  (`incomplete.rule`).
- `branches` es `all protected` o una lista de ramas protegidas. Una lista vacía es
  todas las ramas. Una rama que la misma política protege se protege primero.
- Todos los usuarios deben ser miembros del proyecto, directamente o por un grupo,
  antes de la ejecución. GitLab descarta a los demás sin decirlo, así que un usuario
  desconocido es `unknown.user` y uno que no es miembro es `conflict.not-member`.
  Lo mismo ocurre con los usuarios que una regla conserva porque no escribiste
  `users`.
- Todos los grupos deben estar por encima del proyecto o invitados a él; si no, es
  `conflict.not-member`. Un compartido que hace la misma ejecución solo lo ve la
  siguiente.
- Las reglas que mantiene el propio GitLab, para code owners e informes, son
  `conflict.rule-type`.
- Una regla con grupos que el token no puede ver los conserva. Se bloquean el cambio
  de sus `groups` y su eliminación (`conflict.hidden`).

Menos aprobaciones, menos ramas, más aprobadores y las eliminaciones son
`sensitive`. También lo es un cambio que quita el último grupo, o que no deja ningún
grupo y menos usuarios que `required`.
