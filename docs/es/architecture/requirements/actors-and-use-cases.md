---
title: Actores y casos de uso
description: Los roles que usan Kitsuform 1.x y los nueve casos de uso que responden a sus objetivos.
---

Un rol no es una persona. Una persona puede tenerlos todos, y un trabajo de CI/CD
puede tener el rol del operador.

<a id="actors"></a>
## Actores

| Actor | Objetivo |
| --- | --- |
| Autor de la política | Escribir una política que diga lo que se quería decir |
| Operador del grupo | Saber qué difiere y llevar GitLab a la política |
| Revisor de cambios | Aprobar un plan y que se aplique exactamente ese plan |
| Trabajo de CI/CD | Hacer el trabajo del operador sin una persona ante un terminal |
| Aplicación integradora | Cargar una política y planificar, desde su propio código |
| GitLab | Actor secundario: guarda el estado y acepta o rechaza cada petición |

<a id="exploring"></a>
## Exploración

![Diagrama de casos de uso: validateConfiguration e inspectConfiguration no contactan con GitLab; inspectInstance, initConfiguration y auditProjects lo leen](../../../_assets/diagrams/actors-and-use-cases.svg)

[Abrir el código PlantUML](../../../_assets/diagrams/sources/actors-and-use-cases.puml)

`initConfiguration()` parte de GitLab y no de una política, así que no incluye nada.
Carga la política que ha escrito antes de devolverla.

<a id="changing"></a>
## Cambios

![Diagrama de casos de uso: savePlan, applyPlan y applySavedPlan incluyen planChanges, iniciados por el operador, un trabajo de CI/CD y el revisor](../../../_assets/diagrams/change-use-cases.svg)

[Abrir el código PlantUML](../../../_assets/diagrams/sources/change-use-cases.puml)

Los tres casos de uso de la derecha incluyen `planChanges()`. Aplicar un plan
guardado también lo incluye, porque el fichero se compara con un plan nuevo.

<a id="catalog"></a>
## Catálogo

| Caso de uso | Comando | Contacta con GitLab | Escribe en GitLab |
| --- | --- | --- | --- |
| [UC-01 `validateConfiguration()`](use-cases/validate-configuration.md) | `config validate` | No | No |
| [UC-02 `inspectConfiguration()`](use-cases/inspect-configuration.md) | `inspect config` | No | No |
| [UC-03 `inspectInstance()`](use-cases/inspect-instance.md) | `inspect instance` | Sí | No |
| [UC-04 `initConfiguration()`](use-cases/init-configuration.md) | `init` | Sí | No |
| [UC-05 `auditProjects()`](use-cases/audit-projects.md) | `audit` | Sí | No |
| [UC-06 `planChanges()`](use-cases/plan-changes.md) | `plan` | Sí | No |
| [UC-07 `savePlan()`](use-cases/save-plan.md) | `plan --out` | Sí | No |
| [UC-08 `applyPlan()`](use-cases/apply-plan.md) | `apply` | Sí | Sí |
| [UC-09 `applySavedPlan()`](use-cases/apply-saved-plan.md) | `apply --plan` | Sí | Sí |

Los nombres son los de esta documentación. La biblioteca ofrece `loadConfig`, que es
la carga de UC-01, y `planGroups`, que es la planificación de UC-06.
