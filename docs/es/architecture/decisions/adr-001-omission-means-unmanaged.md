---
title: "ADR-001: Omitir significa no gestionar"
description: Por qué un ajuste que la política no menciona se deja como está en lugar de restablecerlo.
nav: "ADR-001: Omission means unmanaged"
---

| Atributo | Valor |
| --- | --- |
| Estado | En vigor en `1.0.0` |
| Primera versión que lo muestra | `0.1.0`, publicada el 2026-12-25 ([changelog](https://github.com/hector-ae21/kitsuform/blob/v1.x/CHANGELOG.md)) |
| Motivo | Se declara en la documentación de la política |

<a id="context"></a>
## Contexto

Una herramienta que compara un fichero con GitLab tiene que dar un significado a lo
que el fichero no dice. Si el silencio significa «desactivado», una línea olvidada
cambia un ajuste, y una política tiene que describirlo todo antes de poder usarse.

<a id="decision"></a>
## Decisión

Lo que la política no declara ni se compara ni se cambia. `null` quita un valor que
dio una capa anterior y deja el ajuste otra vez sin gestionar. Para eliminar algo
hace falta una palabra propia: `state: absent` para una regla o una label, y
`exact` para las personas y grupos que no aparecen en la lista.

<a id="consequences"></a>
## Consecuencias

- Una política se puede adoptar ajuste a ajuste.
- Borrar una línea deja de gestionar un ajuste. No lo deshace.
- La lista de ajustes que compara un plan es la de la política, así que un plan sin
  cambios no dice nada sobre los demás.
- Cuando GitLab sustituye una regla entera, Kitsuform tiene que devolver lo que esta
  contiene y la política no menciona, o bloquear el cambio.

<a id="evidence"></a>
## Evidencia

- [Fichero de política](../../reference/policy-file.md)
- [`shape.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/shape.test.ts): "every key is compared when equal, different and absent"
- [`edges.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/edges.test.ts): "a later layer replaces a list, and null removes it"
