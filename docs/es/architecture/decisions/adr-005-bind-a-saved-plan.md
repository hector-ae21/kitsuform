---
title: "ADR-005: Vincular un plan guardado y compararlo con uno nuevo"
description: Por qué un plan guardado vale para una política, versión, instancia, usuario y plazo, y solo mientras GitLab dé el mismo plan.
nav: "ADR-005: Bind a saved plan and compare it with a fresh one"
---

| Atributo | Valor |
| --- | --- |
| Estado | En vigor en `1.0.0` |
| Primera versión que lo muestra | `0.2.0`, publicada el 2026-12-25 ([changelog](https://github.com/hector-ae21/kitsuform/blob/v1.x/CHANGELOG.md)) |
| Motivo | Se declara en el README: aplica exactamente lo que se revisó |

<a id="context"></a>
## Contexto

Un plan se revisa en un momento y se aplica en otro. Entre ambos pueden cambiar la
política, la instancia o el estado de GitLab, y el propio fichero se puede editar.

<a id="decision"></a>
## Decisión

El fichero conserva la versión, la dirección, el usuario, el resumen criptográfico
de la política, la selección y una caducidad. `apply --plan` los comprueba, vuelve a
planificar y compara cada cambio y diferencia bloqueada. Si algo difiere, no se
aplica nada. Lo que se escribe es el plan nuevo, nunca el fichero.

<a id="consequences"></a>
## Consecuencias

- Quien revisa aprueba unos cambios, y se hacen exactamente esos.
- No hace falta confiar en el fichero, firmarlo ni cifrarlo. Hay que mantenerlo
  privado.
- Un cambio de algo no relacionado dentro de la misma selección deja el plan
  obsoleto. Las selecciones reducidas duran más.
- El mismo usuario tiene que crear y aplicar el plan, así que un plan hecho con un
  token que solo lee no se puede aplicar con el token de otro usuario.
- Tras actualizar Kitsuform, hay que volver a crear los planes guardados.

<a id="evidence"></a>
## Evidencia

- [`src/plan/saved.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/saved.ts), [Cómo se aplican los cambios](../../reference/apply-behavior.md)
- [`saved-plan.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/saved-plan.test.ts): "a saved plan is refused as a whole when anything differs"
- [`safety.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safety.test.ts): "a saved plan is refused when what is blocked differs"
- [`safeguards.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safeguards.test.ts): "a saved plan is refused when a name now belongs to another id"
