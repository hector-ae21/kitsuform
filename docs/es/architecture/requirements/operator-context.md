---
title: Contexto del operador
description: Un único modelo de estados de lo que tiene el operador, y qué caso de uso de Kitsuform pasa de un estado al siguiente.
---

Kitsuform no guarda nada entre dos ejecuciones. Lo que queda lo tiene el operador:
una política, un informe o un fichero con un plan. Este modelo nombra esas
situaciones. Cada caso de uso lleva al operador de una a otra.

![Diagrama de estados desde no tener política hasta una política validada, y de ahí a hallazgos, un plan presentado, un plan guardado y cambios aplicados](../../../_assets/diagrams/operator-context.svg)

[Abrir el código PlantUML](../../../_assets/diagrams/sources/operator-context.puml)

<a id="states"></a>
## Estados

| Estado | Lo que tiene el operador |
| --- | --- |
| `NO_POLICY` | Ninguna política que se cargue |
| `INSTANCE_KNOWN` | La versión, la edición y el plan de GitLab, y los datos del token |
| `POLICY_VALIDATED` | Una política que se carga sin ningún problema |
| `FINDINGS_REPORTED` | Los proyectos que no cumplen las reglas de auditoría |
| `PLAN_PRESENTED` | Un plan en pantalla o como JSON |
| `PLAN_SAVED` | Un fichero que `apply --plan` acepta durante un tiempo limitado |
| `CHANGES_APPLIED` | Un resultado por cada cambio |

<a id="notes-on-the-transitions"></a>
## Notas sobre las transiciones

- `inspectInstance()` no necesita política, así que se puede usar en cualquier
  momento. El diagrama lo muestra una vez.
- `applyPlan()` parte de la política, no de un plan presentado. Hace su propio
  plan, lo muestra y pregunta.
- `applySavedPlan()` es la única transición que depende del resultado de una
  ejecución anterior.
- Tras cualquiera de los cuatro últimos estados la política sigue siendo válida, así
  que el operador puede volver a empezar desde `POLICY_VALIDATED`.
- `CHANGES_APPLIED` no significa que se hicieran todos los cambios. Lo dicen los
  resultados.
