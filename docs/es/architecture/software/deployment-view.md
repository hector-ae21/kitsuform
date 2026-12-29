---
title: Vista de despliegue
description: Dónde se ejecuta Kitsuform, qué tiene que haber en esa máquina y qué conexiones abre.
---

![Diagrama de despliegue: una estación de trabajo y un runner de CI/CD obtienen Kitsuform del registro de npm, las releases de GitHub o un registro de contenedores y llegan a una instancia de GitLab por HTTPS](../../../_assets/diagrams/deployment-view.svg)

[Abrir el código PlantUML](../../../_assets/diagrams/sources/deployment-view.puml)

<a id="nodes"></a>
## Nodos

| Nodo | Qué contiene | Durante cuánto tiempo |
| --- | --- | --- |
| Estación de trabajo | Kitsuform como paquete de npm sobre Node.js 24 o posterior, como ejecutable o como imagen de contenedor; la política, un plan guardado y el token en el entorno | Mientras su propietario los conserve |
| Runner de CI/CD | Una imagen con Node.js 24 o la imagen de Kitsuform, la política extraída del repositorio, variables enmascaradas y un artefacto | El trabajo. El artefacto del componente dura una semana. |
| Instancia de GitLab | Los grupos y proyectos | Siempre |
| Registro de npm | El paquete publicado | Se contacta solo para instalarlo |
| Releases de GitHub | Los ejecutables y sus sumas de comprobación | Se contactan solo para instalarlos |
| GitHub Container Registry y Docker Hub | La imagen de contenedor | Se contactan solo para descargarla |

No hay nada que desplegar como servicio y no se abre ningún puerto.

<a id="connections"></a>
## Conexiones

| Conexión | Sentido | Protección |
| --- | --- | --- |
| De la máquina a GitLab | Saliente | HTTPS. HTTP se acepta solo para la máquina local. |
| De la máquina a npm | Saliente, al instalar | La de npm. El paquete se publica con procedencia. |
| De la máquina a las releases de GitHub | Saliente, al instalar | HTTPS. `SHA256SUMS` comprueba cada archivo. |
| De la máquina a un registro de contenedores | Saliente, al descargar | La del registro |

Una ejecución necesita una sola dirección y su prefijo de ruta. Las redirecciones no
se siguen, así que un proxy que responde con una termina la ejecución. Para una
autoridad de certificación privada, consulta la
[guía](../../guides/private-certificate-authority.md).

<a id="files-that-need-care"></a>
## Ficheros que requieren cuidado

| Fichero | Por qué |
| --- | --- |
| Plan guardado | Contiene nombres y ajustes de proyectos privados. Se crea con el modo `0600`, que Windows ignora. |
| Artefacto del plan de un trabajo | El mismo contenido, visible para quien pueda descargarlo |
| Política | No contiene ningún secreto, pero decide adónde van los secretos |

Evidencia: [`src/plan/saved.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/saved.ts), [`src/gitlab/address.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/gitlab/address.ts), [`templates/plan.yml`](https://github.com/hector-ae21/kitsuform/blob/v1.x/templates/plan.yml).
