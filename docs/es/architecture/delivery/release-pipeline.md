---
title: Proceso de publicación
description: Cómo va una versión de Kitsuform desde una pull request hasta npm.
nav: Pipeline de publicación
---

<a id="the-package"></a>
## El paquete

![Diagrama de componentes desde la pull request, por las comprobaciones, la etiqueta de versión y el workflow de publicación, hasta npm, la GitHub Release y los registros de contenedores](../../../_assets/diagrams/release-pipeline.svg)

[Abrir el código PlantUML](../../../_assets/diagrams/sources/release-pipeline.puml)

| Paso | Qué comprueba o hace |
| --- | --- |
| Pull request | `npm run verify` en Node.js 24 y 26, y el mínimo de cobertura |
| Fusión en `v1.x` | Comprueba los metadatos de la versión, crea la etiqueta de Git de la versión si es nueva e inicia la publicación |
| Validación | La etiqueta, la versión y la rama coinciden, la versión no se publicó desde otro commit y los ficheros generados están al día |
| Compilación | Compila el paquete en un trabajo que no puede publicar |
| Ejecutables | Compila y prueba el ejecutable de cada sistema y procesador en un runner propio; todos tienen que salir bien antes de publicar nada |
| Publicación | Comprueba que el paquete está completo y lo publica en npm con una identidad de corta duración en lugar de un token almacenado |
| GitHub Release | Notas tomadas del changelog, los esquemas JSON, los ejecutables y las sumas de comprobación de estos ficheros |
| Imagen de contenedor | Después de npm, compila la imagen para `linux/amd64` y `linux/arm64` y la sube a GitHub Container Registry y después a Docker Hub |

Una fusión que no cambia la versión encuentra su etiqueta de Git y su GitHub
Release, y no publica nada. Una etiqueta sin su GitHub Release vuelve a iniciar la
publicación.

Los workflows son [`.github/workflows/ci.yml`](https://github.com/hector-ae21/kitsuform/blob/v1.x/.github/workflows/ci.yml) y
[`.github/workflows/release.yml`](https://github.com/hector-ae21/kitsuform/blob/v1.x/.github/workflows/release.yml).

<a id="other-checks"></a>
## Otras comprobaciones

| Workflow | Cuándo | Qué |
| --- | --- | --- |
| [`.github/workflows/security.yml`](https://github.com/hector-ae21/kitsuform/blob/v1.x/.github/workflows/security.yml) | Pull requests y una programación | Dependencias nuevas y análisis estático |
| [`.github/workflows/compatibility.yml`](https://github.com/hector-ae21/kitsuform/blob/v1.x/.github/workflows/compatibility.yml) | Cada mes | Kitsuform contra la GitLab Community Edition admitida más reciente y la más antigua |

<a id="the-documentation"></a>
## La documentación

La documentación está en [`docs/`](https://github.com/hector-ae21/kitsuform/tree/HEAD/docs) del
repositorio del producto, en inglés y en español. Se comprueba en cada pull request y se publica en
<https://docs.harrechea.dev/es/kitsuform/>. El sitio muestra la versión actual.
Sus políticas de ejemplo se cargan con el paquete en cada pull request.
