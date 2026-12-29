---
title: Seguridad
description: Qué promete Kitsuform, adónde va el token y cómo informar de una vulnerabilidad.
nav: Resumen de seguridad
---

- Solo `apply` cambia GitLab. Un comando que solo lee no envía nunca más que
  peticiones `GET`.
- El fichero de política no puede elegir adónde se envía el token.
- El token, y los secretos que GitLab devuelve como tales, no aparecen nunca en
  ninguna salida ni fichero guardado. Un secreto que alguien escribió en una
  descripción u otro texto forma parte de ese texto.
- El texto que viene de GitLab no puede cambiar lo que muestra el terminal.

Lee el [modelo de amenazas](threat-model.md) y los [tokens](tokens.md).

<a id="report-a-vulnerability"></a>
## Informar de una vulnerabilidad

No abras una incidencia pública. Usa el
[informe privado de vulnerabilidades](https://github.com/hector-ae21/kitsuform/security/advisories/new)
de GitHub.

La última versión `1.x` recibe correcciones, desde la rama `v1.x`; `0.x` no recibe
ninguna.
