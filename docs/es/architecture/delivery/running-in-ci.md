---
title: Ejecución en CI
description: Cómo separa Kitsuform el plan de una merge request de la aplicación de la rama por defecto en GitLab CI/CD.
---

![Diagrama de componentes con un plan en la merge request que solo lee, una aplicación en la rama por defecto y una desatendida programada](../../../_assets/diagrams/ci-pipelines.svg)

[Abrir el código PlantUML](../../../_assets/diagrams/sources/ci-pipelines.puml)

El primer trabajo viene con Kitsuform. Los otros dos son ejemplos de la
[guía](../../guides/run-in-ci.md), y cada proyecto escribe los suyos.

<a id="three-jobs-two-tokens"></a>
## Tres trabajos, dos tokens

| Trabajo | Se ejecuta en | Token | Escribe |
| --- | --- | --- | --- |
| `kitsuform-plan` | Merge requests y la rama por defecto | `read_api` | No |
| Aplicación | La rama por defecto, iniciado a mano | `api`, protegido | Sí |
| Aplicación programada | Una programación de la rama por defecto | `api`, protegido | Sí |

Un trabajo de una merge request ejecuta lo que dice la rama. Por eso no recibe ni el
token que escribe ni los secretos de la política.

<a id="what-the-component-does"></a>
## Qué hace el componente

1. Instala el paquete en un directorio propio, sin las variables del trabajo y sin
   scripts de instalación.
2. Ejecuta `plan --allow-missing-values --format json`.
3. Conserva `kitsuform-plan.json` como artefacto durante una semana, para quienes
   tengan el rol Developer o superior.
4. Con `KITSUFORM_COMMENT_TOKEN`, escribe un comentario en la merge request y lo
   actualiza más tarde. Este token se quita del entorno del plan.
5. Falla cuando el código de salida es `2` o más.

<a id="exit-codes-in-a-job"></a>
## Códigos de salida en un trabajo

| Salida de `plan` | Resultado de `kitsuform-plan` |
| --- | --- |
| `0`, `1` | Pasa. Los cambios pendientes son para lo que sirve una merge request. |
| `2`, `3`, `4`, `5` | Falla |

Un trabajo que ejecuta `kitsuform plan` por sí mismo falla también con `1`.

<a id="without-a-terminal"></a>
## Sin un terminal

Un trabajo no puede responder a una pregunta. `apply` no escribe nada allí sin
`--yes`, y un grupo con cambios destructivos se rechaza sin `--allow-destructive`.
Así, una aplicación programada no elimina una label ni escribe sobre un secreto
salvo que su comando lo diga.

<a id="evidence"></a>
## Evidencia

- [`templates/plan.yml`](https://github.com/hector-ae21/kitsuform/blob/v1.x/templates/plan.yml)
- [`template.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/template.test.ts): "the job installs without the variables of the job and prints no plan"
- [`template.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/template.test.ts): "the comment fences what it shows and escapes what cannot be seen"
- [`edges.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/edges.test.ts): "questions are only asked at a terminal"
