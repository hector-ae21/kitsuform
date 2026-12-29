---
title: Versiones
description: Qué aporta cada versión de Kitsuform y el aviso de seguridad de 0.4.0 y 0.5.0.
nav: Introducción a las versiones
---

Esta documentación cubre todas las `1.x` de Kitsuform, validada con `1.3.1`.

> [!CAUTION]
> **Seguridad: variables de grupo con ámbito creadas por 0.4.0 y 0.5.0**
>
> En GitLab Enterprise Edition sin licencia Premium, lo que incluye el nivel
> Free, esas versiones creaban una variable de CI/CD de grupo que tenía un
> ámbito de entorno, y GitLab la guardaba para todos los entornos (`*`). La
> ejecución la informaba como fallida, y la variable se quedaba.
> [Comprueba tus grupos](upgrading.md#check-the-scoped-variables-of-your-groups).

## 1.x

| Versión | Fecha | Qué aporta |
| --- | --- | --- |
| `1.3.1` | 2026-12-29 | La documentación se ha trasladado a <https://docs.harrechea.dev/kitsuform/>, en inglés y en español, y los enlaces del paquete apuntan allí. |
| `1.3.0` | 2026-12-29 | Sin argumentos, `kitsuform` muestra su ayuda y sale con 0. Antes salía con 2, así que un script que dependiera de ese fallo debe comprobar sus argumentos. |
| `1.2.2` | 2026-12-29 | Una corrección de la línea de comandos: cuando quien lee cierra la salida antes de tiempo, como al enviar `kitsuform --help` a `head -1`, ya no se imprime un error `write EPIPE` sin capturar. El resto de la salida se descarta y el comando termina con su propio código de salida. |
| `1.2.1` | 2026-12-29 | Una corrección de los [ejecutables de Linux](../getting-started/install.md#linux-executables): los de 1.2.0 necesitaban `libatomic`, que muchos sistemas no tienen, y allí no arrancaban. Todos los ejecutables se compilan ahora con Node.js 24.24.0. |
| `1.2.0` | 2026-12-29 | [Ejecutables únicos](../getting-started/install.md) para Linux, macOS y Windows, en x64 y arm64, adjuntos a la release de GitHub y recogidos en su `SHA256SUMS`, y una imagen de contenedor para `linux/amd64` y `linux/arm64`. Sus ejecutables de Linux necesitaban `libatomic`. |
| `1.1.2` | 2026-12-28 | Una corrección del [componente de CI/CD](../guides/run-in-ci.md): instala por defecto la versión con la que se publica. El de 1.1.1 instalaba la 1.1.0. |
| `1.1.1` | 2026-12-28 | Una corrección de la [biblioteca](../reference/api.md#plangroups): `planGroups` rechaza con `usage.invalid-value` una `concurrency` que no sea un número entero de 1 a 16. Con `0`, un número negativo o `NaN` no terminaba nunca. |
| `1.1.0` | 2026-12-28 | [`url_from`](../reference/webhooks.md#addresses-that-are-secrets) lee del entorno la dirección de un webhook, con el aviso `webhooks.not-compared`. Los secretos se ocultan también en sus formas codificadas para URL, y una dirección que empieza por `HTTP://` cuenta como enviada por `http`. `value_from`, `url_from` y `token_from` solo leen variables que el entorno tiene. |
| `1.0.1` | 2026-12-26 | Los códigos `run.unsupported-node` y `run.stale-build` quedan [documentados](../reference/codes.md), `plan.schema.json` se adjunta a la release de GitHub y, con `--format json`, una ejecución que no puede arrancar tiene ahora `warnings`. |
| `1.0.0` | 2026-12-26 | La primera versión estable. [Lo que se mantiene en `1.x`](compatibility.md#what-stays-the-same-in-1x), GitLab 18.0 o posterior, la corrección de seguridad anterior, `warnings` en la salida JSON y [cambios incompatibles](upgrading.md). |

## 0.x

`0.x` ya no recibe correcciones: [actualiza a 1.0](upgrading.md). Al principio solo
leía GitLab. `apply`, los planes guardados, las ramas y etiquetas protegidas y las
labels llegaron en `0.2.0`; los grupos, miembros, grupos compartidos e `init` en
`0.3.0`; las variables, webhooks, claves de despliegue y el componente de CI/CD en
`0.4.0`; y las familias de GitLab Premium en `0.5.0`. Todo está en `1.x`.

El [registro de cambios](https://github.com/hector-ae21/kitsuform/blob/v1.3.1/CHANGELOG.md) recoge todos los cambios.

Ejecuta `kitsuform --version` para ver cuál tienes.
