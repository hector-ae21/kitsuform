---
title: Modelo de dominio
description: Los conceptos de Kitsuform, desde la política cargada hasta el resultado de un cambio, y las invariantes que se cumplen en ellos.
---

El modelo tiene dos mitades. La primera dice lo que se quiere. La segunda dice lo
que difiere y cómo terminó.

<a id="what-is-wanted"></a>
## Lo que se quiere

![Diagrama de clases: una configuración contiene grupos, con subgrupos, proyectos y capas, que se resuelven en la política de un objetivo](../../../_assets/diagrams/domain-model.svg)

[Abrir el código PlantUML](../../../_assets/diagrams/sources/domain-model.puml)

| Concepto | Significado |
| --- | --- |
| `LoadedConfig` | Los ficheros combinados, con sus resúmenes criptográficos |
| `GroupConfig` | Un grupo declarado, con sus reglas de auditoría, exclusiones, capas, subgrupos y proyectos |
| `PolicyLayer` | Los valores escritos en un lugar |
| `ResolvedPolicy` | Lo que se aplica a un objetivo y el origen de cada valor |
| `Target` | Un grupo o proyecto, con su política resuelta y los límites de su visibilidad |

<a id="what-differs"></a>
## Lo que difiere

![Diagrama de clases: un plan contiene grupos y objetivos, con cambios planificados y diferencias bloqueadas, y cada cambio termina en un resultado](../../../_assets/diagrams/change-model.svg)

[Abrir el código PlantUML](../../../_assets/diagrams/sources/change-model.puml)

| Concepto | Significado |
| --- | --- |
| `Change` | Lo que se muestra y se guarda: acción, clave, antes, después y riesgo |
| `Planned` | Un cambio con lo que su adaptador necesita para hacerlo, y las condiciones de su orden |
| `Blocked` | Lo que se pidió y no se puede aplicar |
| `BuiltPlan` | El plan en memoria |
| `SavedPlan` | Lo que un fichero conserva de él, con sus vínculos |
| `Outcome` | Cómo terminó un cambio o una diferencia bloqueada |

`Planned` nunca contiene el valor de un secreto. Los tipos están en [`src/types`](https://github.com/hector-ae21/kitsuform/tree/v1.x/src/types).

<a id="invariants"></a>
## Invariantes

- Una diferencia da un `Change` o un `Blocked`, nunca ninguno.
- Cada `Change` y cada `Blocked` termina en exactamente un `Outcome` cuando se
  aplica.
- Un objetivo que no se puede leer da un error. No es un plan vacío.
- Lo observado es un valor, no disponible o ilegible. Ninguno de los dos últimos
  significa que no haya valor.
- `destructive` es una propiedad del cambio, decidida por su adaptador. La
  confirmación solo la lee.

<a id="risk"></a>
## Riesgo

| Riesgo | Ejemplos |
| --- | --- |
| `normal` | Otro método de fusión, una label nueva |
| `sensitive` | Una visibilidad más amplia, quitar una protección, el primer token de un webhook |
| `destructive` | Eliminar una label, escribir sobre una variable, quitar un miembro, dejar de conservar los últimos artefactos |

Cada página de referencia de la [política](../../reference/index.md) da el riesgo de
sus propias claves.
