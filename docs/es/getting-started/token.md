---
title: Crear un token
description: Qué token de GitLab necesita Kitsuform, con qué rol y ámbito, y cómo pasárselo.
---

Usa un token de acceso de grupo con el rol `Maintainer`. Cubre el grupo y sus
subgrupos.

| Quieres | Ámbito | Rol |
| --- | --- | --- |
| Leer: `plan`, `audit`, `init`, `inspect instance` | `read_api` | `Maintainer` |
| Cambiar ajustes de proyectos con `apply` | `api` | `Maintainer` |
| Cambiar ajustes, miembros, grupos compartidos o variables de un grupo | `api` | `Owner` |

Pon el token en `KITSUFORM_TOKEN` o, en su defecto, en `GITLAB_TOKEN`.

<!-- tabs -->

#### macOS and Linux

```bash
read -rs KITSUFORM_TOKEN
export KITSUFORM_TOKEN
```

#### PowerShell

`-MaskInput` necesita [PowerShell 7.1 o posterior](https://learn.microsoft.com/powershell/module/microsoft.powershell.utility/read-host).

```powershell
$env:KITSUFORM_TOKEN = Read-Host -MaskInput
```

<!-- /tabs -->

Comprueba qué es el token:

```console
kitsuform inspect instance
```

Muestra la versión y la edición de GitLab, y el nombre, el tipo, los ámbitos y la
caducidad del token.

No escribas el token en el fichero de política ni en la línea de comandos.
Kitsuform solo lo lee del entorno y nunca lo imprime.

Consulta [tokens](../security/tokens.md) para saber qué puede leer cada rol.

A continuación, [escribe la primera política](first-policy.md).
