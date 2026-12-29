---
title: UC-08 applyPlan()
description: Especificación del caso de uso que muestra un plan, pregunta, lo escribe en GitLab y relee lo que este tiene.
---

<a id="use-case-information"></a>
## Información del caso de uso

| Atributo | Valor |
| --- | --- |
| Identificador | UC-08 |
| Nombre | `applyPlan()` |
| Actor principal | Operador del grupo, o un trabajo de CI/CD |
| Objetivo | Llevar GitLab a la política |
| Precondición | La política se carga y hay un token con el ámbito `api` y un rol suficiente |
| Poscondición de éxito | Cada cambio queda `applied` y se releyó |
| Poscondición de fallo | Cada cambio que no se hizo queda `failed` o `blocked`, con un motivo. Lo que se hizo se conserva. |
| Comando | `kitsuform apply` |

<a id="specification-diagram"></a>
## Diagrama de especificación

![Diagrama de estados UML que especifica la conversación de applyPlan](../../../../_assets/diagrams/uc-apply-plan.svg)

[Abrir el código PlantUML](../../../../_assets/diagrams/sources/uc-apply-plan.puml)

<a id="detailed-conversation"></a>
## Conversación detallada

| Turno | Parte | Intercambio |
| --- | --- | --- |
| 1 | Operador del grupo | Pide aplicar, para todos los grupos o para una selección |
| 2 | Kitsuform | Hace el plan como en [UC-06](plan-changes.md), tras rechazar un token sin `api` |
| 3 | Kitsuform | Muestra el plan, nombra la instancia y pregunta |
| 4 | Operador del grupo | Responde, y escribe la ruta de cada grupo con cambios destructivos |
| 5 | Kitsuform | Lee cada familia de nuevo, la escribe y la relee |
| 6 | Operador del grupo | Lee los resultados |

<a id="two-confirmations"></a>
## Dos confirmaciones

| Situación | Qué se necesita |
| --- | --- |
| Cambios, en un terminal | Responder que sí. Por defecto es no. |
| Cambios, sin terminal | `--yes` |
| Cambios destructivos, en un terminal | Además la ruta del grupo, escrita, o `--allow-destructive` |
| Cambios destructivos, con `--yes` | Además `--allow-destructive` |

Un grupo cuyos cambios destructivos no se autorizaron se rechaza entero
(`destructive.not-allowed`), y los demás grupos continúan. Cuando nada difiere,
no se pregunta nada.

<a id="internal-states"></a>
## Estados internos

| Estado | Descripción | Responsabilidad |
| --- | --- | --- |
| `ChoosingScope` | Se da la selección | Lo mismo que en UC-06 |
| `Planning` | Se hace el plan | Enviar solo peticiones `GET` hasta la respuesta |
| `Confirming` | La pregunta está abierta | No escribir nada sin un sí |
| `Writing` | Las familias se escriben en orden | Comprobar justo antes y releer después |

<a id="connection-with-the-operator-context"></a>
## Conexión con el contexto del operador

- `POLICY_VALIDATED` → `applyPlan()` → `CHANGES_APPLIED`

| Salida | Significado |
| --- | --- |
| `0` | Todos los cambios se aplicaron, o nada difiere |
| `1` | No se confirmó. Cuando el plan tiene además una diferencia bloqueada, el código es `4`. |
| `2` | La política, la selección o una opción no es válida |
| `3` | No hay token, le falta `api`, o GitLab rechazó algo |
| `4` | Algo se bloqueó, o un proyecto no se pudo leer |
| `5` | Un cambio falló, o GitLab falló |

<a id="vocabulary"></a>
## Vocabulario

**Operador del grupo** pide, lee, confirma.
**Kitsuform** planifica, pregunta, comprueba, escribe, verifica. No deshace.

<a id="references"></a>
## Referencias

- [Cómo se aplican los cambios](../../../reference/apply-behavior.md)
- [Planificar y aplicar](../../behavior/plan-and-apply.md)
- Código: [`src/commands/apply.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/apply.ts), [`src/cli/confirm.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/cli/confirm.ts), [`src/apply/group.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/apply/group.ts)
