---
title: "ADR-016: Sin casos especiales para una empresa o un lenguaje"
description: Por qué Kitsuform no tiene ninguna regla propia para una organización, plataforma o lenguaje de programación.
nav: "ADR-016: No special case for a company or a language"
---

| Atributo | Valor |
| --- | --- |
| Estado | En vigor en `1.0.0` |
| Primera versión que lo muestra | `0.1.0`, publicada el 2026-12-25 ([changelog](https://github.com/hector-ae21/kitsuform/blob/v1.x/CHANGELOG.md)) |
| Motivo | Se declara en CONTRIBUTING.md |

<a id="context"></a>
## Contexto

Las convenciones difieren: qué temas necesita un proyecto, qué reglas tiene una
biblioteca, cómo se llama un tipo. Una herramienta que conoce algunas decide por
todos.

<a id="decision"></a>
## Decisión

El código nunca pregunta a qué empresa, plataforma o lenguaje pertenece un proyecto.
Si un cambio necesitara eso, a la política le falta una forma de decirlo. Los tipos
son nombres que define la política.

<a id="consequences"></a>
## Consecuencias

- La misma versión sirve para cualquier grupo, y todas las convenciones están en la
  política.
- Un tipo significa solo lo que la política escribe bajo él, y no se deduce del
  contenido de un proyecto.
- Quien quiera una base tiene que escribirla o importar una. Los
  [ejemplos](../../examples/index.md) son un punto de partida.

<a id="evidence"></a>
## Evidencia

- [`CONTRIBUTING.md`](https://github.com/hector-ae21/kitsuform/blob/v1.x/CONTRIBUTING.md), "The one rule about the code"
- [`src/config/resolve.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/resolve.ts)
