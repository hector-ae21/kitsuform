---
title: "ADR-013: Demostrar el ámbito antes de enviar el valor"
description: Por qué una variable de grupo con ámbito nueva se crea con un valor provisional antes de recibir su valor.
nav: "ADR-013: Prove the scope before sending the value"
---

| Atributo | Valor |
| --- | --- |
| Estado | En vigor en `1.0.0` |
| Primera versión que lo muestra | `1.0.0`, publicada el 2026-12-26 ([changelog](https://github.com/hector-ae21/kitsuform/blob/v1.x/CHANGELOG.md)) |
| Motivo | Se declara en el changelog |

<a id="context"></a>
## Contexto

En una Enterprise Edition sin licencia Premium, GitLab acepta una variable de grupo
con un ámbito de entorno y la guarda para todos los entornos. En `0.4.0` y `0.5.0`
el valor iba en esa petición, así que llegaba a trabajos que no debían verlo. La
relectura lo advertía demasiado tarde.

<a id="decision"></a>
## Decisión

Cuando GitLab dice que no tiene licencia, o rechaza los webhooks del grupo, la
creación se bloquea. En cualquier otro caso que no sea Community Edition, la
variable se crea con un valor provisional aleatorio. El valor se envía solo después
de que GitLab muestre el ámbito que se pidió. En caso contrario, se elimina el valor
provisional.

<a id="consequences"></a>
## Consecuencias

- Al crearlo, un valor nunca se guarda con un ámbito más amplio que el que le da la
  política.
- Crear una variable así requiere más peticiones.
- Una ejecución que se interrumpe a la fuerza entretanto deja un valor provisional.
- En este caso no basta con verificar después de escribir: se verifica antes de
  enviar el secreto.

<a id="evidence"></a>
## Evidencia

- [`CHANGELOG.md`](https://github.com/hector-ae21/kitsuform/blob/v1.x/CHANGELOG.md), [`src/resources/variables/scoped-create.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/variables/scoped-create.ts)
- [`scoped-variable.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/scoped-variable.test.ts): "a dropped scope is noticed before the value is sent"
- [`scoped-variable.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/scoped-variable.test.ts): "after a creation without an answer the value is not sent"
