---
title: Visión
description: El problema que resuelve Kitsuform, sus funciones, lo que deja fuera y las restricciones con las que trabaja.
---

<a id="problem"></a>
## Problema

| Elemento | Enunciado |
| --- | --- |
| El problema | Los ajustes de los grupos y proyectos de GitLab se cambian uno a uno, a mano, y se desvían entre sí. |
| Afecta a | Quien responde de la configuración de muchos proyectos. |
| Su efecto | Nadie puede decir en un solo lugar cómo debería ser un proyecto, ni qué difiere de ello. |
| Una solución | Mantendría el estado deseado en un fichero revisado, mostraría cada diferencia y cambiaría solo lo aprobado. |

<a id="position"></a>
## Posicionamiento

Kitsuform es una herramienta de línea de comandos y una pequeña biblioteca para
GitLab. Compara una política YAML con los grupos y proyectos de una instancia. Se
ejecuta, responde y termina: no tiene servidor, base de datos ni proceso en segundo
plano.

<a id="features"></a>
## Funciones

| Función | Enunciado | Casos de uso |
| --- | --- | --- |
| F-01 Estado declarado | Una sola política abarca grupos, subgrupos y proyectos, con valores por defecto, tipos y proyectos concretos | [UC-01](use-cases/validate-configuration.md), [UC-02](use-cases/inspect-configuration.md) |
| F-02 Partir de lo que existe | `init` escribe la política que pide lo que un grupo tiene ahora | [UC-04](use-cases/init-configuration.md) |
| F-03 Vista previa completa | Un plan enumera los cambios, lo que no se puede aplicar y lo que no se pudo leer | [UC-06](use-cases/plan-changes.md) |
| F-04 Ejecución revisada | Un plan se puede guardar y se aplica solo si GitLab sigue dando el mismo plan | [UC-07](use-cases/save-plan.md), [UC-09](use-cases/apply-saved-plan.md) |
| F-05 Escrituras verificadas | Cada escritura se relee, y cada cambio termina en un resultado | [UC-08](use-cases/apply-plan.md) |
| F-06 Secretos fuera del fichero | La política nombra variables de entorno, nunca valores | [UC-06](use-cases/plan-changes.md), [UC-08](use-cases/apply-plan.md) |
| F-07 Auditoría | Un informe de los proyectos sin descripción, temas o tipo | [UC-05](use-cases/audit-projects.md) |
| F-08 Resultados legibles por máquina | Un documento JSON con un esquema publicado, códigos y códigos de salida documentados | Todos menos UC-04 |

<a id="what-can-be-managed"></a>
## Qué se puede gestionar

| Objetivo | Familias |
| --- | --- |
| Grupo y subgrupo | Ajustes, variables de CI/CD, webhooks, miembros, grupos compartidos |
| Proyecto | Ajustes, claves de despliegue, ramas protegidas, etiquetas protegidas, labels, variables de CI/CD, webhooks, miembros, grupos compartidos, reglas de push, ajustes de aprobación, reglas de aprobación, entornos protegidos |

La lista es la de [`src/resources/registry.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/registry.ts).

<a id="what-is-left-out"></a>
## Lo que queda fuera

- Kitsuform no crea, elimina, mueve ni renombra grupos y proyectos.
- No decide el tipo de un proyecto. Lo escribe la política.
- No vigila GitLab. La desviación se corrige cuando se inicia una ejecución, por
  ejemplo [de forma programada](../../guides/correct-drift.md).
- No deshace un cambio. Consulta
  [ADR-011](../decisions/adr-011-no-rollback.md).
- No busca secretos en repositorios, pipelines ni registros de trabajos.
- La biblioteca carga una política y planifica. No exporta ninguna función que
  escriba.

<a id="constraints"></a>
## Restricciones

| Restricción | Origen |
| --- | --- |
| Node.js 24 o posterior para el paquete de npm; los ejecutables y la imagen lo incluyen | [`package.json`](https://github.com/hector-ae21/kitsuform/blob/v1.x/package.json), [`bin/kitsuform.js`](https://github.com/hector-ae21/kitsuform/blob/v1.x/bin/kitsuform.js) |
| GitLab 18.0.0 o posterior; una anterior produce un aviso | [`src/gitlab/minimum-version.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/gitlab/minimum-version.ts) |
| HTTPS, o HTTP solo en la máquina local | [`src/gitlab/address.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/gitlab/address.ts) |
| Un token con `read_api` para leer y `api` para aplicar | [`src/plan/session.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/session.ts) |
| Una sola dependencia en ejecución, el analizador de YAML | [`package.json`](https://github.com/hector-ae21/kitsuform/blob/v1.x/package.json) |
