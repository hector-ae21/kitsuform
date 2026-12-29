---
title: "ADR-002: Sin estado local"
description: Por qué Kitsuform no guarda ningún fichero de estado y compara la política con GitLab en cada ejecución.
nav: "ADR-002: No local state"
---

| Atributo | Valor |
| --- | --- |
| Estado | En vigor en `1.0.0` |
| Primera versión que lo muestra | `0.1.0`, publicada el 2026-12-25 ([changelog](https://github.com/hector-ae21/kitsuform/blob/v1.x/CHANGELOG.md)) |

<a id="context"></a>
## Contexto

Algunas herramientas recuerdan lo que crearon para saber después qué pueden
eliminar. Esa memoria hay que guardarla, bloquearla, protegerla y repararla cuando
deja de coincidir con la realidad.

<a id="decision"></a>
## Decisión

Cada ejecución lee GitLab y lo compara con la política. No se recuerda nada entre
dos ejecuciones. El único fichero que una ejecución puede dejar para otra es un
plan guardado, y este se compara con un plan nuevo antes de usarlo.

<a id="consequences"></a>
## Consecuencias

- No hay estado que perder, compartir o reparar, y una ejecución puede empezar en
  cualquier máquina.
- Una ejecución que se detiene a mitad se continúa con otro `apply`.
- Kitsuform no puede saber que creó algo. Para que se elimine una regla, la política
  dice `absent`.
- Una regla de etiqueta temporal se reconoce por su forma, así que una regla con esa
  forma exacta se toma por una de Kitsuform. Consulta
  [ADR-014](adr-014-replace-tag-rules-under-a-lock.md).
- Cada ejecución vuelve a leer todo lo que necesita.

<a id="evidence"></a>
## Evidencia

- [`src/plan/build.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/build.ts), [`src/plan/saved.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/saved.ts)
- [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts): "a first apply makes every change, and the second plan is empty"
- [`bridge.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/bridge.test.ts): "only rules in the exact form, locked and not declared, are leftovers"
