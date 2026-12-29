---
title: "ADR-003: Bloquear lo que no se puede aplicar ni demostrar"
description: Por qué una diferencia que no es seguro aplicar se informa como bloqueada en lugar de intentarla u omitirla.
nav: "ADR-003: Block what cannot be applied or proven"
---

| Atributo | Valor |
| --- | --- |
| Estado | En vigor en `1.0.0` |
| Primera versión que lo muestra | `0.1.0`, publicada el 2026-12-25 ([changelog](https://github.com/hector-ae21/kitsuform/blob/v1.x/CHANGELOG.md)) |
| Motivo | Se declara en el README: una vista previa completa |

<a id="context"></a>
## Contexto

GitLab puede omitir un ajuste que el token no puede ver, aceptar una petición que no
lleva a cabo, o describir una entrada de una forma que Kitsuform no conoce. Cada
cosa se podría adivinar, y una suposición errónea elimina una protección.

<a id="decision"></a>
## Decisión

Lo observado es un valor, no disponible o ilegible, y los dos últimos nunca cuentan
como un valor. Una diferencia que no se puede aplicar con seguridad queda
`blocked`, con un código y un motivo, y la ejecución termina con `4`. Una entrada de
una clase desconocida no se devuelve.

<a id="consequences"></a>
## Consecuencias

- Se puede confiar en que un plan está completo, también respecto a lo que no puede
  hacer.
- Un ajuste bloqueado no detiene a los demás.
- Un token con un rol bajo da muchos ajustes bloqueados en lugar de un plan corto
  que parece correcto.
- Algunos cambios que GitLab aceptaría hay que hacerlos a mano.

<a id="evidence"></a>
## Evidencia

- [`README.md`](https://github.com/hector-ae21/kitsuform/blob/v1.x/README.md), [`src/types/resources.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/types/resources.ts), [`src/resources/grants.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/grants.ts)
- [`edges.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/edges.test.ts): "an access entry of an unknown kind is not sent back"
- [`premium-safety.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/premium-safety.test.ts): "approval settings that GitLab does not return are unreadable, not unset"
- [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts): "a branch rule that cannot be rewritten safely is left alone"
