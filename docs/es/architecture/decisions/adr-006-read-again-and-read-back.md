---
title: "ADR-006: Leer de nuevo antes de escribir y releer después"
description: Por qué cada familia se planifica de nuevo justo antes de escribirla y se compara otra vez después.
nav: "ADR-006: Read again before a write and read back after it"
---

| Atributo | Valor |
| --- | --- |
| Estado | En vigor en `1.0.0` |
| Primera versión que lo muestra | `0.2.0`, publicada el 2026-12-25 ([changelog](https://github.com/hector-ae21/kitsuform/blob/v1.x/CHANGELOG.md)) |
| Motivo | Se declara en la documentación sobre cómo se aplican los cambios |

<a id="context"></a>
## Contexto

Una pregunta puede quedar abierta mucho tiempo, y aplicar muchos proyectos tarda un
rato. GitLab además responde con éxito a algunas peticiones que no lleva a cabo.

<a id="decision"></a>
## Decisión

Justo antes de escribir cada familia, se lee y se planifica de nuevo. Un cambio que
ya no es el que se mostró queda bloqueado con `conflict.changed`. Después de
escribir, la familia se lee una vez más, y un cambio queda `applied` solo cuando
GitLab lo tiene. Cuando una petición no tiene una respuesta clara, decide esta
lectura, y la escritura no se envía otra vez.

<a id="consequences"></a>
## Consecuencias

- Un resultado dice lo que GitLab tiene, no lo que respondió.
- Aplicar envía más peticiones que cambios tiene.
- Queda un breve intervalo entre la comprobación y la escritura. Un cambio hecho en
  él se sobrescribe.
- Lo que GitLab nunca muestra no se puede verificar.

<a id="evidence"></a>
## Evidencia

- [`src/apply/group.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/apply/group.ts), [Cómo se aplican los cambios](../../reference/apply-behavior.md)
- [`safety.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safety.test.ts): "what changed while the question was open is not written"
- [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts): "a success GitLab did not carry out is a failure, for every kind of write"
- [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts): "an unknown answer is settled by reading again, and never sent twice"
