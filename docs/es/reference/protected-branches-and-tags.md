---
title: Ramas y etiquetas protegidas
description: Claves de protected_branches y protected_tags, con roles, usuarios y grupos.
---

*Disponible desde 0.2.0.*

`protected_branches` y `protected_tags` son listas, escritas en `defaults`, en un
tipo o en un proyecto. Una capa posterior sustituye la lista entera, y `null` la
quita. Lo que la lista no nombra se deja como está; `state: absent` elimina algo.

```yaml
defaults:
  protected_branches:
    - name: main
      push: no one
      merge: maintainers
      deploy_keys: [release]
    - name: old/*
      state: absent
  protected_tags:
    - name: v*
      create: maintainers
```

<a id="branches"></a>
## Ramas

Una regla se identifica por su nombre, comodines incluidos. Una clave que no
escribes conserva lo que tiene GitLab. Proteger una rama nueva necesita `push` y
`merge`. `deploy_keys` nombra, por título, claves del proyecto con acceso de
escritura; `[]` las quita todas.

| Clave | Valores | Significado |
| --- | --- | --- |
| `name` | texto | Nombre; `*` es un comodín. |
| `push` | `no one`, `developers`, `maintainers`, `administrators`, o una lista de entradas `level`, `user` o `group` | Quién puede hacer push. Necesaria para proteger una rama nueva. |
| `merge` | `no one`, `developers`, `maintainers`, `administrators`, o una lista de entradas `level`, `user` o `group` | Quién puede hacer merge. Necesaria para proteger una rama nueva. |
| `allow_force_push` | `true`, `false` | Force push. Una protección nueva usa `false`. |
| `deploy_keys` | lista de textos | Títulos de las claves de despliegue que pueden hacer push. |
| `state` | `present`, `absent` | `absent` la quita. Por defecto, `present`. |

Las claves de despliegue en una regla de rama que aún no existe se bloquean en
Community Edition, o en una edición desconocida, anterior a la 18.11. Consulta la
[compatibilidad](../releases/compatibility.md).

<a id="tags"></a>
## Etiquetas

`create` dice quién puede crear una etiqueta que coincida con el nombre. Con un solo
nivel, una regla que admite usuarios, grupos o varios roles no se sustituye.

| Clave | Valores | Significado |
| --- | --- | --- |
| `name` | texto | Nombre; `*` es un comodín. |
| `create` | `no one`, `developers`, `maintainers`, `administrators`, o una lista de entradas `level`, `user` o `group` | Quién puede crear una etiqueta que coincida. |
| `state` | `present`, `absent` | `absent` la quita. Por defecto, `present`. |

<a id="users-and-groups"></a>
## Usuarios y grupos

*Disponible desde 0.5.0.* Una lista de usuarios, grupos o varios roles necesita
GitLab Premium. Se probó en GitLab EE 19.7 sin licencia y contra un sustituto local
de los endpoints Premium, no en Premium.

```yaml
protected_branches:
  - name: main
    push: [{ group: my-company/release }]
    merge: [{ level: maintainers }, { user: ana }]
protected_tags:
  - { name: "v*", create: [{ user: ana }] }
```

`push`, `merge` y `create` admiten un nivel, como antes, o una lista de entradas
`level`, `user` y `group`, que se compara como conjunto y se escribe entera. Los
usuarios necesitan al menos el rol Developer, y un grupo debe estar invitado al
propio proyecto, por ejemplo en `shared_with`. Un grupo por encima del proyecto no
se puede invitar, así que no se puede nombrar aquí.

- Una regla que contiene usuarios o grupos sigue siendo `conflict.access-levels`
  cuando la política da un solo nivel.
- Los roles de miembro personalizados no se gestionan, y una regla que contiene uno
  no se cambia.
- Una regla que contiene usuarios o grupos no se quita: quítala a mano.
- En Community Edition se bloquea una lista que nombre un usuario, un grupo o más de
  un rol.
- GitLab EE sin licencia rechaza una lista de rama que nombre un usuario o un grupo,
  y no cambia nada.
- Una entrada que no nombra a nadie solo se lee como rol cuando GitLab la describe
  como ese rol, o no la describe. Cualquier otra cosa, como un grupo o una clave de
  despliegue que el token no ve, se deja como está y bloquea lo que la sustituiría o
  quitaría.

Cómo se cambia una regla se explica en
[cómo se aplican los cambios](apply-behavior.md#protected-branches).
