---
title: Contexto del sistema
description: Quién inicia Kitsuform, a través de qué interfaz y cómo llega a una instancia de GitLab.
---

![Diagrama de contexto de las personas, trabajos de CI/CD y aplicaciones alrededor de Kitsuform, que lee la política y usa las API REST y GraphQL de GitLab](../../../_assets/diagrams/system-context.svg)

[Abrir el código PlantUML](../../../_assets/diagrams/sources/system-context.puml)

<a id="neighbors"></a>
## Vecinos

| Vecino | Relación |
| --- | --- |
| Repositorio de la política | Contiene la política y sus importaciones. Kitsuform lee ficheros; no usa Git. |
| API REST v4 | Se usa para todas las lecturas de un plan y para casi todas las escrituras. |
| API GraphQL | La usa solo `apply`, para cambiar una rama protegida sin sustituirla cuando la política da un rol en cada lado. |
| Entorno | Contiene el token, la dirección y los secretos que nombra la política. |
| Registro de npm | Distribuye el paquete. No se contacta con él en tiempo de ejecución. |

## Interfaces

| Interfaz | Ofrece | Escribe en GitLab |
| --- | --- | --- |
| Línea de comandos | Los siete [comandos](../../reference/commands.md) | Solo `apply` |
| Biblioteca | `loadConfig`, `planGroups`, las dos clases de error y sus tipos | Nunca |
| Componente de CI/CD | Un trabajo que ejecuta `plan` | Solo un comentario opcional, con un token propio |

La biblioteca es lo que exporta [`src/index.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/index.ts). El componente es
[`templates/plan.yml`](https://github.com/hector-ae21/kitsuform/blob/v1.x/templates/plan.yml).

<a id="one-instance-for-each-run"></a>
## Una instancia por ejecución

Una ejecución habla con una sola dirección. Viene de `--host`, después de
`KITSUFORM_HOST`, después de `CI_SERVER_URL`, y es `https://gitlab.com` cuando no se
da ninguna. La política puede decir para qué instancia es, y eso solo se comprueba.
Consulta [ADR-004](../decisions/adr-004-the-policy-never-chooses-the-host.md).
