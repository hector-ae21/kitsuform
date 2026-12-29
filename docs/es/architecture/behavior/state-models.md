---
title: Modelos de estados
description: Los estados de un cambio y de un plan guardado en Kitsuform, con lo que mueve cada uno y dónde termina.
---

Solo dos cosas tienen vida propia: un cambio, dentro de una ejecución, y un plan
guardado, entre dos ejecuciones.

<a id="a-change"></a>
## Un cambio

![Diagrama de estados de un cambio que se compara, se planifica, se confirma, se comprueba de nuevo y se escribe, y termina como applied, failed o blocked](../../../_assets/diagrams/change-lifecycle.svg)

[Abrir el código PlantUML](../../../_assets/diagrams/sources/change-lifecycle.puml)

| Estado | Significado |
| --- | --- |
| Comparado | El objetivo se leyó y la clave se comparó |
| Planificado | Difiere y se puede aplicar |
| Bloqueado | Difiere y no se puede |
| Confirmado | El operador aceptó, dos veces si es destructivo |
| Comprobado de nuevo | Sigue siendo el cambio que se mostró |
| Escrito | La petición se envió |
| `applied` | GitLab se leyó y lo tiene |
| `failed` | GitLab lo rechazó o no lo tiene |
| `blocked` | No se intentó o no se pudo intentar |

Los tres últimos son resultados y son definitivos para la ejecución. Un cambio
`failed` se puede volver a planificar. Sin confirmación, el código es
`blocked.declined` y no se intentó nada.

Cuando GitLab nunca muestra lo que se escribió, como un valor oculto, `applied`
significa que la escritura se aceptó y que el resto del recurso está como se pidió.

<a id="a-saved-plan"></a>
## Un plan guardado

![Diagrama de estados de un plan guardado que es válido hasta que se aplica, caduca, deja de coincidir con su política, instancia o usuario, o queda obsoleto](../../../_assets/diagrams/saved-plan-lifecycle.svg)

[Abrir el código PlantUML](../../../_assets/diagrams/sources/saved-plan-lifecycle.puml)

| Estado | Significado | Código de `apply --plan` |
| --- | --- | --- |
| Válido | Pasaría todas las comprobaciones | Ninguno |
| Caducado | Su plazo terminó | `plan.expired` |
| No coincidente | Otra versión, política, instancia o usuario | `plan.mismatch` |
| Obsoleto | GitLab ya no da el mismo plan | `plan.stale` |
| Aplicado | Se usó | Ninguno |

Los estados no se escriben en el fichero. Cada `apply --plan` averigua cuál se da.
Por eso también un plan que se aplicó está normalmente obsoleto: una vez hechos sus
cambios, un plan nuevo ya no los tiene. La excepción es un plan que solo rota
secretos, porque esas escrituras se planifican cada vez. Una falta de coincidencia
y un plan obsoleto se pueden deshacer volviendo a la política, el usuario o el
estado para los que se hizo.

<a id="evidence"></a>
## Evidencia

- [`src/apply/group.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/apply/group.ts), [`src/plan/saved.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/saved.ts), [`src/exit.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/exit.ts)
- [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts): "nothing to change asks nothing, and text reports each outcome"
- [`saved-plan.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/saved-plan.test.ts): "a saved plan expires, and only a complete one is saved"
- [`contract.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/contract.test.ts): "every situation exits as it did in 1.0"
