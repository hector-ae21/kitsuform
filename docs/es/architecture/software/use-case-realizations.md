---
title: Realizaciones de casos de uso
description: Qué módulos de Kitsuform llevan a cabo la planificación, la aplicación de un plan guardado y la escritura de una primera política, y en qué orden.
---

Estos diagramas muestran el código que hay detrás de tres casos de uso. Los demás
son partes de ellos.

## `planChanges()`

![Diagrama de secuencia desde el comando plan, pasando por el constructor, el recorrido, el resolutor y los adaptadores, hasta el cliente de GitLab](../../../_assets/diagrams/realization-plan.svg)

[Abrir el código PlantUML](../../../_assets/diagrams/sources/realization-plan.puml)

`walk.ts` sabe de grupos y proyectos, y nada de las familias. `build.ts` sabe de
familias, y nada de cómo se encontró un proyecto. `audit` usa el mismo recorrido
con otro visitante, así que ambos comandos ven los mismos proyectos.

## `applySavedPlan()`

![Diagrama de secuencia en el que el comando apply lee y comprueba el plan guardado, abre una sesión, planifica de nuevo, compara, pregunta y ejecuta](../../../_assets/diagrams/realization-apply-saved-plan.svg)

[Abrir el código PlantUML](../../../_assets/diagrams/sources/realization-apply-saved-plan.puml)

Lo que se aplica es el plan nuevo, una vez que es igual al guardado. El fichero
nunca es el origen de una escritura.
[UC-08](../requirements/use-cases/apply-plan.md) sigue el mismo camino sin las
llamadas a `saved.ts`.

## `initConfiguration()`

![Diagrama de secuencia en el que el comando init abre una sesión, lee una instantánea del grupo, carga el texto desde un fichero temporal y lo escribe](../../../_assets/diagrams/realization-init.svg)

[Abrir el código PlantUML](../../../_assets/diagrams/sources/realization-init.puml)

El fichero temporal se elimina se cargue o no la política.

<a id="from-use-case-to-module"></a>
## Del caso de uso al módulo

| Caso de uso | Módulo del comando | Colaboradores principales |
| --- | --- | --- |
| UC-01 | [`src/commands/config.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/config.ts) | `config/load.ts`, `config/validate.ts`, `config/shape.ts` |
| UC-02 | [`src/commands/inspect-config.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/inspect-config.ts) | `config/resolve.ts` |
| UC-03 | [`src/commands/inspect.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/inspect.ts) | `plan/session.ts`, `gitlab/instance.ts` |
| UC-04 | [`src/commands/init.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/init.ts) | `plan/snapshot.ts`, `config/load.ts` |
| UC-05 | [`src/commands/audit.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/audit.ts) | `plan/walk.ts` |
| UC-06 | [`src/commands/plan.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/plan.ts) | `plan/build.ts`, `plan/tree.ts`, `resources/` |
| UC-07 | [`src/commands/plan.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/plan.ts) | `plan/saved.ts` |
| UC-08 | [`src/commands/apply.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/apply.ts) | `cli/confirm.ts`, `apply/execute.ts`, `apply/group.ts` |
| UC-09 | [`src/commands/apply.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/apply.ts) | `plan/saved.ts`, y los de UC-08 |
