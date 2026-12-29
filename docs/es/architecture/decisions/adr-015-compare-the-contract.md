---
title: "ADR-015: Comparar cada versión con el contrato registrado"
description: Por qué lo que publicó 1.0 se guarda en ficheros, y una prueba compara cada cambio con ellos.
nav: "ADR-015: Compare each version with the recorded contract"
---

| Atributo | Valor |
| --- | --- |
| Estado | En vigor en `1.0.0` |
| Primera versión que lo muestra | `1.0.0`, publicada el 2026-12-26 ([changelog](https://github.com/hector-ae21/kitsuform/blob/v1.x/CHANGELOG.md)) |
| Motivo | Se declara en la documentación de compatibilidad |

<a id="context"></a>
## Contexto

Los scripts dependen de opciones, códigos de salida, códigos y campos. Una lista de
promesas en un documento no advierte el cambio que rompe una.

<a id="decision"></a>
## Decisión

Los esquemas, comandos, códigos, códigos de salida, exportaciones, entradas de los
componentes, una política y un plan guardado de `1.0` se registran como ficheros.
Una prueba compara los actuales con ellos. Una eliminación o una restricción falla,
y una adición pasa.

<a id="consequences"></a>
## Consecuencias

- Una ruptura se detecta en la pull request que la introduce.
- Una adición hay que registrarla a propósito, para que las versiones posteriores la
  conserven.
- El texto para personas no forma parte del contrato, así que los scripts tienen que
  usar la salida JSON y los códigos.

<a id="evidence"></a>
## Evidencia

- [Compatibilidad](../../releases/compatibility.md), [`test/fixtures/contract/1.0`](https://github.com/hector-ae21/kitsuform/tree/v1.x/test/fixtures/contract/1.0)
- [`contract.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/contract.test.ts): "a removal or an incompatible change fails, and an addition passes"
- [`contract.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/contract.test.ts): "its saved plan is still read"
