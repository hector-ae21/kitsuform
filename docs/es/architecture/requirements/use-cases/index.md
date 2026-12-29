---
title: Especificaciones de casos de uso
description: Los nueve casos de uso de Kitsuform 1.x, cada uno especificado como una conversación con sus precondiciones, sus estados y sus salidas.
nav: Catálogo de casos de uso
---

Cada página tiene las mismas partes: una tabla con los datos, un diagrama de la
conversación, los turnos, los estados internos y los estados del
[contexto del operador](../operator-context.md) en los que puede terminar.

| Caso de uso | Actor principal | Termina en |
| --- | --- | --- |
| [UC-01 `validateConfiguration()`](validate-configuration.md) | Autor de la política | `POLICY_VALIDATED` |
| [UC-02 `inspectConfiguration()`](inspect-configuration.md) | Autor de la política | `POLICY_VALIDATED` |
| [UC-03 `inspectInstance()`](inspect-instance.md) | Operador del grupo | `INSTANCE_KNOWN` |
| [UC-04 `initConfiguration()`](init-configuration.md) | Autor de la política | `POLICY_VALIDATED` |
| [UC-05 `auditProjects()`](audit-projects.md) | Operador del grupo | `FINDINGS_REPORTED` |
| [UC-06 `planChanges()`](plan-changes.md) | Operador del grupo | `PLAN_PRESENTED` |
| [UC-07 `savePlan()`](save-plan.md) | Operador del grupo | `PLAN_SAVED` |
| [UC-08 `applyPlan()`](apply-plan.md) | Operador del grupo | `CHANGES_APPLIED` |
| [UC-09 `applySavedPlan()`](apply-saved-plan.md) | Revisor de cambios | `CHANGES_APPLIED` |

<a id="how-to-read-the-diagrams"></a>
## Cómo leer los diagramas

- Cada flecha dentro de la caja grande es un turno. La nota dice quién actúa, en
  negrita.
- Las cajas pequeñas son los estados internos. Cada página los nombra en una tabla.
- Una flecha que sale de la caja termina en un estado del contexto del operador. Una
  naranja es el final cuando no se alcanzó el objetivo.

<a id="exit-codes"></a>
## Códigos de salida

Cuando se dan varias situaciones, gana la primera de `5`, `3`, `2`, `4`, `1`, `0`.
La regla está en [`src/exit.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/exit.ts), y el significado de cada código en
[códigos de salida](../../../reference/exit-codes.md).
