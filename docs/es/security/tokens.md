---
title: Tokens
description: Roles y scopes que necesita un token de Kitsuform, y qué job puede recibir qué token.
---

Usa un token de acceso de grupo con el rol `Maintainer`. El scope `read_api` basta
para todos los comandos que leen; `apply` necesita `api` y no arranca sin él.

## Roles

Medido con tokens de grupo del scope `read_api` en GitLab 19.7:

- Un token Guest, Reporter o Developer no recibe los ajustes de CI, así que todo lo
  que hay bajo `ci` se informa como bloqueado. Un Guest recibe aún menos.
- Un token Maintainer recibe todos los ajustes de un proyecto.

Cambiar los ajustes, miembros, grupos compartidos o variables de un grupo necesita
el rol `Owner`.

Un ajuste que GitLab no devuelve nunca se informa como sin cambios.

<a id="where-the-token-lives"></a>
## Dónde está el token

Kitsuform lo lee solo de `KITSUFORM_TOKEN` o, en su defecto, de `GITLAB_TOKEN`, y
nunca lo imprime. No lo escribas en el fichero de política ni en la línea de
comandos.

Un token `read_api` de un grupo lo lee entero, incluidos los valores de sus
variables. Protégelo como un secreto.

La [guía de CI](../guides/run-in-ci.md#tokens) dice qué job puede recibir qué
token.
