---
title: Resolución de problemas
description: Mensajes habituales de Kitsuform, qué significan y qué hacer.
---

Cada fallo tiene un código. Con `--format json` aparece en la salida; la
[referencia de códigos](../reference/codes.md) los enumera todos.

<a id="the-token-is-refused"></a>
## El token se rechaza

| Síntoma | Qué hacer |
| --- | --- |
| `No token` | Define `KITSUFORM_TOKEN` o `GITLAB_TOKEN`. |
| `The token can only read` | `apply` necesita el ámbito `api`. |
| `GitLab rejected the token` | Comprueba que es válido, no ha caducado y es de esta instancia. |
| `not found, or the token cannot see it` | Comprueba la ruta del grupo y el rol del token. |

Ejecuta `kitsuform inspect instance` para ver el token que usa Kitsuform.

<a id="many-settings-are-blocked"></a>
## Muchos ajustes aparecen bloqueados

`unavailable.setting` significa que GitLab no devolvió el ajuste. Lo más habitual es
que el rol del token sea demasiado bajo: usa `Maintainer`. Si no, la edición, el
plan o la versión de GitLab no lo tienen. Los tokens Guest, Reporter y Developer no
reciben los ajustes bajo `ci`.

<a id="premium-families-are-blocked"></a>
## Las familias Premium aparecen bloqueadas

Las reglas de push, las aprobaciones y los entornos protegidos necesitan GitLab
Premium. Cuando la instancia lo tiene, puede que el rol del token sea demasiado
bajo (usa `Maintainer`) o que la función esté desactivada en el proyecto. Consulta
[aprobaciones y entornos](approvals-and-environments.md).

<a id="the-policy-does-not-load"></a>
## La política no carga

`config.invalid` enumera todos los problemas con fichero y línea. Las claves
desconocidas, los valores erróneos, las claves duplicadas y los tipos sin definir
son errores. También lo es cualquier cosa que parezca un token de GitLab.

`config.unknown-project` significa que el fichero declara un proyecto que el grupo
no tiene. Corrige la ruta o comprueba que el token puede verlo.

`config.host-mismatch` significa que el `host` del fichero no es la dirección de la
ejecución. Si el fichero está bien, pasa `--host`.

<a id="a-saved-plan-is-refused"></a>
## Se rechaza un plan guardado

Un plan guardado se rechaza cuando ha caducado, o cuando ha cambiado la versión de
Kitsuform, la instancia, el usuario del token, la política o lo que tiene GitLab.
Crea uno nuevo con `plan --out`.

<a id="nothing-is-applied-without-a-terminal"></a>
## Sin terminal no se aplica nada

`apply` pregunta antes de escribir. Sin terminal, pasa `--yes`. Los cambios
destructivos necesitan además `--allow-destructive`.

<a id="the-connection-fails"></a>
## Falla la conexión

`gitlab.unavailable` significa que no se pudo llegar a GitLab o que falló. Revisa
la dirección, la red y, con una autoridad privada,
[`NODE_EXTRA_CA_CERTS`](private-certificate-authority.md).

`gitlab.rate-limit` significa que GitLab está limitando las peticiones. Espera o
baja `--concurrency`.
