---
title: Componentes en ejecución
description: De qué se encarga cada carpeta del código de Kitsuform, qué puede usar y qué reglas las mantienen separadas.
---

![Diagrama de componentes: línea de comandos y biblioteca, comandos, configuración, planificación, aplicación, adaptadores, cliente de GitLab e informes](../../../_assets/diagrams/runtime-components.svg)

[Abrir el código PlantUML](../../../_assets/diagrams/sources/runtime-components.puml)

<a id="responsibilities"></a>
## Responsabilidades

| Componente | Se encarga de | No se encarga de |
| --- | --- | --- |
| [`cli/`](https://github.com/hector-ae21/kitsuform/tree/v1.x/src/cli) y [`cli.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/cli.ts) | Opciones, terminal, confirmación, elección de la salida, ocultación, código de salida | Lo que hace un comando |
| [`commands/`](https://github.com/hector-ae21/kitsuform/tree/v1.x/src/commands) | Los pasos de cada comando, un módulo para cada uno | Comparar o escribir un recurso |
| [`config/`](https://github.com/hector-ae21/kitsuform/tree/v1.x/src/config) | Ficheros, estructura, combinación, capas y origen de cada valor | Nada de lo que dice GitLab |
| [`plan/`](https://github.com/hector-ae21/kitsuform/tree/v1.x/src/plan) | Sesión, selección, construcción de un plan, planes guardados, la lectura de `init` | Escribir |
| [`apply/`](https://github.com/hector-ae21/kitsuform/tree/v1.x/src/apply) | Orden, comprobación, escritura, relectura, un resultado por cada cambio | Cómo se escribe una familia |
| [`resources/`](https://github.com/hector-ae21/kitsuform/tree/v1.x/src/resources) | Un adaptador para cada familia | El orden entre familias |
| [`gitlab/`](https://github.com/hector-ae21/kitsuform/tree/v1.x/src/gitlab) | Dirección, peticiones, reintentos, páginas, errores, datos de la instancia | Lo que significa una respuesta para una política |
| [`report/`](https://github.com/hector-ae21/kitsuform/tree/v1.x/src/report) | Texto, esquema JSON, escapado y ocultación | Decidir un código de salida |
| [`types/`](https://github.com/hector-ae21/kitsuform/tree/v1.x/src/types) | Los tipos compartidos | El comportamiento |

<a id="the-contract-of-an-adapter"></a>
## El contrato de un adaptador

Cada familia implementa las mismas cuatro operaciones. La interfaz es
`ResourceAdapter`, en [`src/types/resources.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/types/resources.ts).

| Operación | Contacta con GitLab | Resultado |
| --- | --- | --- |
| `read` | Solo `GET` | El estado que se necesita para comparar |
| `plan` | No | Cambios, y diferencias bloqueadas con un motivo |
| `apply` | Escribe | Los cambios que no salieron adelante |
| `verify` | Solo `GET` | Para cada cambio que GitLab no tiene, lo que sí tiene |

El registro da el orden en que se escriben las familias. Una familia nueva se añade
ahí. Consulta [ADR-008](../decisions/adr-008-one-adapter-per-family.md).

<a id="rules-that-keep-the-parts-apart"></a>
## Reglas que mantienen separadas las partes

| Regla | Cómo se mantiene |
| --- | --- |
| Solo el cliente contacta con GitLab | [`scripts/verify-source-policy.mjs`](https://github.com/hector-ae21/kitsuform/blob/v1.x/scripts/verify-source-policy.mjs) rechaza `fetch` en cualquier otro sitio |
| Leer y escribir son dos objetos | Un adaptador recibe un lector para planificar, y un escritor solo para aplicar |
| Solo `executePlan` crea un escritor | [`src/apply/execute.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/apply/execute.ts) es el único que llama a `createWriter` |
| Las claves de una política se enumeran una vez | [`src/config/shape.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/shape.ts) alimenta el cargador, el esquema y las tablas de la documentación |
| Los códigos de diagnóstico se enumeran una vez | [`src/codes.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/codes.ts), que una prueba compara con el código |

<a id="cooperation-in-one-run"></a>
## Cooperación en una ejecución

1. `cli.ts` lee las opciones y llama a un módulo de `commands/`.
2. El comando carga la política y después abre una sesión.
3. `plan/` recorre los grupos, resuelve la política de cada objetivo y pide a cada
   adaptador su parte.
4. Para `apply`, la confirmación decide, y `apply/` lleva a cabo lo permitido.
5. `cli.ts` quita los secretos del resultado, lo imprime y fija el código de salida.
