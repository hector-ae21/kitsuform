---
title: "ADR-012: Una sola estructura para el cargador, el esquema y la documentación"
description: Por qué cada clave de una política figura en un solo fichero, y el resto se genera a partir de él.
nav: "ADR-012: One shape for the loader, the schema and the documentation"
---

| Atributo | Valor |
| --- | --- |
| Estado | En vigor en `1.0.0` |
| Primera versión que lo muestra | `0.1.0`, publicada el 2026-12-25 ([changelog](https://github.com/hector-ae21/kitsuform/blob/v1.x/CHANGELOG.md)) |
| Motivo | Se declara en CONTRIBUTING.md |

<a id="context"></a>
## Contexto

Las claves de una política las necesitan el código que la comprueba, el esquema JSON
que usa un editor y la documentación. Tres listas acabarían divergiendo.

<a id="decision"></a>
## Decisión

`src/config/shape.ts` es la única lista. El cargador comprueba contra ella, y el
esquema y las tablas de la documentación se generan a partir de ella. Una
comprobación falla cuando un fichero generado no está al día.

<a id="consequences"></a>
## Consecuencias

- Una clave desconocida siempre se puede rechazar, porque la lista está completa.
- Una clave nueva llega al editor y a la documentación en el mismo cambio.
- Lo que la estructura no puede expresar, como la relación entre dos claves, se
  comprueba aparte cuando se carga la política.

<a id="evidence"></a>
## Evidencia

- [`CONTRIBUTING.md`](https://github.com/hector-ae21/kitsuform/blob/v1.x/CONTRIBUTING.md), [`src/config/shape.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/shape.ts), [`scripts/generate.mjs`](https://github.com/hector-ae21/kitsuform/blob/v1.x/scripts/generate.mjs)
- [`shape.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/shape.test.ts): "the published schema accepts a policy with every key and refuses a typo"
