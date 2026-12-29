---
title: Vista de contenedores
description: El proceso, los ficheros y las interfaces que participan en una ejecución de Kitsuform, y lo que pasa entre ellos.
---

Kitsuform es un solo proceso. Arranca, ejecuta un comando y termina. Todo lo que
necesita le llega como un fichero, una variable de entorno o una respuesta de
GitLab.

![Diagrama de contenedores: Kitsuform entre la política, el entorno, el plan guardado y la salida en una máquina de confianza, y las API de GitLab](../../../_assets/diagrams/container-view.svg)

[Abrir el código PlantUML](../../../_assets/diagrams/sources/container-view.puml)

<a id="elements"></a>
## Elementos

| Elemento | Clase | Responsabilidad |
| --- | --- | --- |
| Línea de comandos | Ejecutable de Node.js | Leer opciones, preguntar, imprimir y fijar el código de salida |
| Biblioteca | Módulo ES, en el proceso de quien la llama | Cargar una política y devolver un plan como datos |
| Ficheros de la política | YAML | Declarar lo que se quiere |
| Entorno | Variables del proceso | Dar la dirección, el token y los secretos que nombra la política |
| Plan guardado | Fichero JSON | Llevar un plan revisado a una ejecución posterior |
| Salida | Texto o un documento JSON | Informar del resultado en la salida estándar y de las notas en la salida de error |
| GitLab | REST v4 y GraphQL | Guardar el estado |

<a id="connections"></a>
## Conexiones

| Desde | Hacia | Forma | Cuándo |
| --- | --- | --- | --- |
| Kitsuform | Ficheros de la política | Lectura de fichero | Todos los comandos menos `init` e `inspect instance` |
| Kitsuform | API REST | HTTPS `GET` | Todos los comandos menos `config validate` e `inspect config` |
| Kitsuform | API REST | HTTPS `POST`, `PUT`, `PATCH`, `DELETE` | `apply`, después de la confirmación |
| Kitsuform | API GraphQL | HTTPS `POST` | `apply`, para cambiar una regla de rama sin sustituirla |
| Kitsuform | Plan guardado | Escritura de fichero | `plan --out` |
| Kitsuform | Plan guardado | Lectura de fichero | `apply --plan` |

No hay caché, fichero de bloqueo ni fichero de estado. Consulta
[ADR-002](../decisions/adr-002-no-local-state.md).

<a id="two-entrances-one-path"></a>
## Dos entradas, un camino

La línea de comandos y la biblioteca usan la misma carga y la misma planificación.
La biblioteca devuelve los errores como `KitsuformError` y `GitLabError`, y quita
el token y los valores de los secretos del plan que devuelve, como hace la línea de
comandos.

Evidencia: [`src/cli.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/cli.ts), [`src/index.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/index.ts), [`src/plan/groups.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/groups.ts) y
[`e2e.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/e2e.test.ts): "the library exports loading and planning".
