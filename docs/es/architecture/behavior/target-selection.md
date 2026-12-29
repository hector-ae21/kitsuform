---
title: Selección de proyectos y grupos
description: Cómo encuentra Kitsuform los grupos y proyectos de una ejecución, cuáles deja fuera y qué dice de ellos.
---

![Diagrama de actividad que toma los grupos declarados, enumera sus proyectos y deja fuera, cuenta, omite o visita cada uno](../../../_assets/diagrams/target-selection.svg)

[Abrir el código PlantUML](../../../_assets/diagrams/sources/target-selection.puml)

<a id="selectors"></a>
## Selectores

| Selector | Efecto | Un valor desconocido |
| --- | --- | --- |
| `--group` | Solo esos grupos declarados. Se puede repetir. | `usage.unknown-group` |
| `--project` | Solo ese proyecto, por su ruta completa o su ruta por debajo del grupo | `usage.unknown-project` |
| `--type` | Solo los proyectos a los que la política da ese tipo | `usage.unknown-type` |

Con `--project` o `--type`, los ajustes, miembros y grupos compartidos de los
grupos quedan fuera del plan, porque la selección trata de proyectos.

<a id="what-is-left-out-and-what-is-said"></a>
## Qué se deja fuera y qué se dice

| Motivo | De dónde viene | Cómo se informa |
| --- | --- | --- |
| No coincide con un selector | Línea de comandos | De ninguna forma: no se pidió |
| Coincide con `exclude` | Política | Se cuenta |
| Pendiente de eliminación | GitLab | Se nombra, con el motivo |
| Archivado | GitLab | Se nombra, con el motivo |
| `manage: false` | Política | Se nombra, con el motivo |

<a id="what-does-not-exist-is-an-error"></a>
## Lo que no existe es un error

Un proyecto declarado que el grupo no tiene hace fallar ese grupo con
`config.unknown-project`. Un subgrupo hace lo mismo con
`config.unknown-subgroup`. Así, un proyecto renombrado se advierte y no se toma por
uno sin política.

<a id="one-group-does-not-stop-the-others"></a>
## Un grupo no detiene a los demás

Los grupos declarados se visitan uno tras otro, y los proyectos de un grupo a la
vez, hasta el número de peticiones que permite `--concurrency`. Un grupo que falla
se informa con su error y el siguiente continúa. Un proyecto que no se puede leer
se informa por separado y el resto del grupo sigue siendo válido.

<a id="evidence"></a>
## Evidencia

- [`src/plan/walk.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/walk.ts), [`src/plan/tree.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/tree.ts), [`src/gitlab/discover.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/gitlab/discover.ts)
- [`cli.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/cli.test.ts): "selectors narrow the run and unknown ones are usage errors"
- [`cli.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/cli.test.ts): "a declared project the group does not have is an error"
- [`config.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/config.test.ts): "exclude patterns"
- [`groups.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/groups.test.ts): "--project and --type leave groups out"
