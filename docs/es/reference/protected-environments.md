---
title: Entornos protegidos
description: Todas las claves de protected_environments y cómo se cambia un entorno sin desprotegerlo.
---

*Disponible desde 0.5.0.*

> [!WARNING]
> **GitLab Premium, sin probar en Premium**
>
> Estas funciones necesitan GitLab Premium. Se desarrollaron con la referencia de
> la API de GitLab 19.7 y se probaron en GitLab EE 19.7 sin licencia y contra un
> sustituto local de los endpoints Premium, no en Premium.

`protected_environments` es una lista para proyectos, en `defaults`, en un tipo o
en una entrada de proyecto.

```yaml
protected_environments:
  - name: production
    deploy: [{ level: maintainers }, { user: ana }]
    approvals: [{ group: my-company/release, required: 1 }]
```

<a id="keys"></a>
## Claves

| Clave | Valores | Significado |
| --- | --- | --- |
| `name` | texto, máximo 255 caracteres | Nombre del entorno. |
| `deploy` | lista de entradas `level`, `user` o `group` | Quién puede desplegar. Necesaria para proteger un entorno nuevo. |
| `approvals` | lista de entradas `level`, `user` o `group`, cada una con `required` | Quién aprueba un despliegue y cuántas aprobaciones de cada uno. |
| `state` | `present`, `absent` | `absent` lo quita. Por defecto, `present`. |

<a id="behavior"></a>
## Comportamiento

Una entrada de `deploy` y de `approvals` es un `level` (`developers`, `maintainers` o
`administrators`), un `user` o un `group`. Los usuarios necesitan al menos el rol
Developer, y un grupo debe estar invitado al propio proyecto, por ejemplo en
`shared_with`; no cuenta un grupo por encima del proyecto ni uno invitado a ese
grupo. Un entorno nuevo necesita `deploy`.

El entorno se cambia sobre sí mismo, añadiendo antes de quitar, y nunca se
desprotege para volver a protegerlo. Una entrada que la política no puede expresar,
como un grupo con miembros heredados, nunca se descarta: si las listas la
quitarían, el cambio es `conflict.access-levels`. Cuando declaras un grupo que
GitLab tiene con sus miembros heredados, se deja como está y la ejecución lo dice.

Que más personas puedan desplegar, menos aprobaciones y las eliminaciones son
`sensitive`.
