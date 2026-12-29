---
title: "ADR-014: Sustituir una regla de etiqueta bajo un bloqueo temporal"
description: Por qué cambiar una etiqueta de Git protegida crea primero una regla más estricta y la elimina al final.
nav: "ADR-014: Replace a tag rule under a temporary lock"
---

| Atributo | Valor |
| --- | --- |
| Estado | En vigor en `1.0.0` |
| Primera versión que lo muestra | `0.2.0`, publicada el 2026-12-25 ([changelog](https://github.com/hector-ae21/kitsuform/blob/v1.x/CHANGELOG.md)) |
| Motivo | Se declara en la documentación sobre cómo se aplican los cambios |

<a id="context"></a>
## Contexto

GitLab no puede editar una etiqueta de Git protegida. Eliminar la regla y crearla de
nuevo deja un momento en el que cualquiera que pueda hacer push puede crear la
etiqueta, y eso es a menudo lo que inicia una publicación.

<a id="decision"></a>
## Decisión

Primero se crea una regla temporal que cubre las mismas etiquetas y no deja que
nadie las cree. Se elimina la regla antigua, se crea la nueva y se elimina la
temporal cuando la nueva está como se pidió. Cada paso se relee antes del siguiente.

<a id="consequences"></a>
## Consecuencias

- En ningún paso puede alguien crear una etiqueta que no permitan ni la regla
  antigua ni la nueva.
- Durante un momento, es posible que nadie pueda crear una etiqueta que coincida.
- Una ejecución que se detiene deja la regla temporal. El siguiente plan la muestra,
  y la siguiente aplicación la elimina.
- Sin fichero de estado, la regla temporal se reconoce por su forma: dos o más
  asteriscos seguidos, bloqueada y no declarada.
- Una regla que lista varias entradas no se sustituye de este modo.

<a id="evidence"></a>
## Evidencia

- [`src/resources/protected-tags/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/protected-tags/adapter.ts), [Cómo se aplican los cambios](../../reference/apply-behavior.md)
- [`bridge.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/bridge.test.ts): "a tag rule is replaced through a locked temporary rule"
- [`bridge.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/bridge.test.ts): "stopping after any request of the bridge leaves it guarded and recoverable"
- [`bridge.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/bridge.test.ts): "a tag rule with more than one level is not replaced"
