---
title: "ADR-011: Sin reversión"
description: Por qué una aplicación que falla conserva lo que ya cambió y dice qué queda pendiente.
nav: "ADR-011: No rollback"
---

| Atributo | Valor |
| --- | --- |
| Estado | En vigor en `1.0.0` |
| Primera versión que lo muestra | `0.2.0`, publicada el 2026-12-25 ([changelog](https://github.com/hector-ae21/kitsuform/blob/v1.x/CHANGELOG.md)) |
| Motivo | Se declara en la documentación sobre cómo se aplican los cambios |

<a id="context"></a>
## Contexto

GitLab no tiene transacciones que abarquen varias peticiones. Deshacer es otra serie
de escrituras, que también pueden fallar y que pueden sobrescribir lo que alguien
hizo entretanto.

<a id="decision"></a>
## Decisión

No se revierte nada. Un fallo no detiene la ejecución, y cada cambio termina como
`applied`, `failed` o `blocked`. La forma de avanzar es otro plan.

<a id="consequences"></a>
## Consecuencias

- Tras un fallo, el estado se conoce y queda entre el antiguo y el nuevo.
- El orden de las escrituras tiene que hacer seguro cada estado intermedio.
- Para volver a un estado anterior, aplica la política anterior. Lo que se eliminó o
  sobrescribió solo se restaura si la política lo describe.
- Dos sustituciones se reparan solas, porque GitLab no puede editar el recurso: un
  grupo compartido que no se pudo volver a crear se restituye, y una regla de
  etiqueta queda bloqueada.

<a id="evidence"></a>
## Evidencia

- [Cómo se aplican los cambios](../../reference/apply-behavior.md), [`src/apply/group.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/apply/group.ts)
- [`groups.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/groups.test.ts): "a share is made again to change it, and put back when that fails"
- [`edges.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/edges.test.ts): "a family that fails half way settles by reading again"
