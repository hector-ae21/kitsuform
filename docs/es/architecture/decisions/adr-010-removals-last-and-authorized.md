---
title: "ADR-010: Las bajas van al final y las pérdidas necesitan su propio sí"
description: Por qué una baja espera al resto de su familia, y por qué --yes no cubre los cambios destructivos.
nav: "ADR-010: Removals go last, and losses need their own yes"
---

| Atributo | Valor |
| --- | --- |
| Estado | En vigor en `1.0.0` |
| Primera versión que lo muestra | `0.2.0`, publicada el 2026-12-25 ([changelog](https://github.com/hector-ae21/kitsuform/blob/v1.x/CHANGELOG.md)) |
| Motivo | Se declara en la documentación sobre cómo se aplican los cambios |

<a id="context"></a>
## Contexto

Sustituir una entrada por otra es un alta y una baja. Si el alta falla y la baja no,
se pierde un acceso o una protección. Además, algunas pérdidas no se pueden reparar
desde GitLab, como el valor anterior de una variable.

<a id="decision"></a>
## Decisión

Dentro de una familia, las bajas solo se hacen cuando todos los demás cambios se
aplicaron. Cada cambio tiene un riesgo, y uno que pierde lo que GitLab no conserva
es `destructive`. Un grupo que tiene uno solo se aplica con `--allow-destructive`, o
cuando se escribe su ruta. En caso contrario, no se aplica nada de ese grupo.

<a id="consequences"></a>
## Consecuencias

- Una sustitución que falla a medias deja las dos entradas, no ninguna.
- Una aplicación desatendida con `--yes` no puede eliminar por sorpresa.
- Un cambio destructivo retiene también los cambios inofensivos de su grupo, hasta
  que se autoriza.
- `--allow-destructive` cubre todos los grupos de la ejecución. Usa `--group` para
  reducirlo.

<a id="evidence"></a>
## Evidencia

- [`src/cli/confirm.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/cli/confirm.ts), [`src/apply/group.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/apply/group.ts)
- [`safety.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safety.test.ts): "a removal waits until everything else of its family was applied"
- [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts): "a destructive change needs more than --yes"
- [`groups.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/groups.test.ts): "an owner is added before the former one leaves"
