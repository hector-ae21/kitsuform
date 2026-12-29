---
title: Ajustes de grupo
description: Todas las claves de los ajustes de un grupo y sus subgrupos, y cómo se aplican.
---

*Disponible desde 0.3.0.*

Estas claves van en `settings` de un grupo o subgrupo declarado. Cambiarlas exige un
token con el rol `Owner`.

| Clave | Atributo de GitLab | Valores | Significado |
| --- | --- | --- | --- |
| `description` | `description` | texto, máximo 500 caracteres | Descripción del grupo. |
| `visibility` | `visibility` | `private`, `internal`, `public` | Quién puede ver el grupo. |
| `request_access` | `request_access_enabled` | `true`, `false` | Los usuarios pueden solicitar acceso. |
| `project_creation` | `project_creation_level` | `no one`, `owner`, `maintainer`, `developer`, `administrator` | Quién puede crear proyectos. |
| `subgroup_creation` | `subgroup_creation_level` | `owner`, `maintainer` | Quién puede crear subgrupos. |
| `two_factor.required` | `require_two_factor_authentication` | `true`, `false` | Los miembros deben usar la autenticación en dos pasos. |
| `two_factor.grace_period` | `two_factor_grace_period` | de 0 a 100000 | Horas antes de exigir la autenticación en dos pasos. |
| `lfs` | `lfs_enabled` | `true`, `false` | Git LFS. |
| `emails` | `emails_enabled` | `true`, `false` | Notificaciones por correo. |
| `mentions` | `mentions_disabled` | `true`, `false` | Se puede mencionar al grupo. |
| `lock_sharing` | `share_with_group_lock` | `true`, `false` | Los proyectos no se pueden compartir con otros grupos. |
| `prevent_outside_sharing` | `prevent_sharing_groups_outside_hierarchy` | `true`, `false` | Solo se pueden invitar grupos de la jerarquía. Solo en grupos de primer nivel. |
| `shared_runners` | `shared_runners_setting` | `enabled`, `disabled_and_overridable`, `disabled_and_unoverridable` | Runners de instancia. |
| `default_branch` | `default_branch` | texto | Rama por defecto de los proyectos nuevos. |
| `default_branch_protection.push` | `default_branch_protection_defaults.allowed_to_push` | `no one`, `developers`, `maintainers`, `administrators` | Quién puede hacer push en ella en los proyectos nuevos. |
| `default_branch_protection.merge` | `default_branch_protection_defaults.allowed_to_merge` | `no one`, `developers`, `maintainers`, `administrators` | Quién puede hacer merge en ella. |
| `default_branch_protection.allow_force_push` | `default_branch_protection_defaults.allow_force_push` | `true`, `false` | Force push. |
| `default_branch_protection.developers_can_initial_push` | `default_branch_protection_defaults.developer_can_initial_push` | `true`, `false` | Los Developer pueden hacer el primer push. |

<a id="how-they-are-applied"></a>
## Cómo se aplican

Todo salvo la visibilidad se escribe en una sola petición.

- **Visibilidad.** Nada puede ser más visible que el grupo en el que está. Un grupo
  solo se abre después de sus ajustes, miembros y grupos compartidos, y solo cuando
  ninguno está bloqueado o ha fallado. Los grupos van de arriba abajo. Una
  visibilidad más restringida se aplica de abajo arriba: primero los proyectos,
  luego los subgrupos y después el grupo. Un grupo que quedaría más restringido que
  algo de su interior, o más visible que el grupo superior, es
  `conflict.visibility`.
- **Protección de los proyectos nuevos.** GitLab sustituye
  `default_branch_protection` entero, así que Kitsuform envía las cuatro partes y
  toma de GitLab las que no declaraste. Una regla que nombra usuarios o varios
  niveles no se puede volver a enviar: `conflict.access-levels`.
- **Subgrupos.** `prevent_outside_sharing` solo existe en un grupo de primer nivel
  (`unavailable.setting` en los demás). `lock_sharing` y `shared_runners` cambian
  además todos los subgrupos, y el plan lo dice.

Estos cambios se marcan como `sensitive`: más visibilidad, activar las solicitudes
de acceso, desactivar la autenticación en dos pasos o alargar su plazo, abrir la
creación de proyectos o subgrupos a un rol inferior, quitar un bloqueo de grupos
compartidos y relajar la protección de las ramas nuevas.
