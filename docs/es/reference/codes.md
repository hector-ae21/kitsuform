---
title: Códigos de bloqueo y error
description: Todos los códigos que Kitsuform informa para diferencias bloqueadas, resultados y fallos.
---

Un código conserva su significado. En los scripts, usa los códigos en lugar de los
mensajes.

<a id="blocked-differences"></a>
## Diferencias bloqueadas

Un plan los informa para una diferencia que no se puede aplicar.

| Código | Significado |
| --- | --- |
| `unavailable.setting` | GitLab no devolvió el ajuste. Lo más habitual es que el rol del token sea demasiado bajo; si no, la edición, el nivel o la versión no lo tienen. |
| `conflict.visibility` | Un proyecto o grupo sería más visible que su grupo, o un grupo más restringido que algo de su interior. |
| `conflict.access-levels` | Una regla o un entorno tiene usuarios, grupos o roles que no se pueden volver a enviar o expresar, o que un plan no puede mostrar. |
| `conflict.rule-type` | Una regla de aprobación de otro tipo tiene ese nombre, o GitLab mantiene la regla. |
| `conflict.not-member` | Un usuario nombrado no es miembro del proyecto, o un grupo no llega a él. |
| `unknown.branch` | Una regla de aprobación nombra una rama que no está protegida. |
| `conflict.inherited` | Un grupo superior es dueño de la regla o label, o ya concede un nivel más alto. |
| `conflict.self` | El cambio afectaría al usuario con el que actúa el token, o a su acceso. |
| `conflict.last-owner` | El grupo se quedaría sin un owner directo que sea una persona activa. |
| `conflict.own-group` | Un compartido con su propio grupo o uno superior. |
| `conflict.sharing-locked` | El grupo no permite este compartido. |
| `incomplete.rule` | A una protección o regla de aprobación nueva le falta algo que necesita. |
| `unknown.deploy-key` | Un título que no nombra exactamente una clave de despliegue con acceso de escritura. |
| `unknown.user` | Un nombre de usuario que GitLab no conoce, o que puede ser un bot. |
| `unknown.group` | Un grupo que el token no puede ver. |
| `missing.value` | La variable de entorno que contiene un valor no existe o está vacía. En `url_from`, también cuando no contiene una dirección que pueda tener un webhook. |
| `conflict.hidden` | `hidden` solo se decide al crear una variable, o una regla de aprobación tiene grupos que el token no puede ver. |
| `conflict.masked` | GitLab no enmascararía el valor. |
| `conflict.duplicate` | El mismo webhook o variable está declarado o existe dos veces. |
| `conflict.shared-title` | Una clave de despliegue con otro título; los títulos se comparten entre proyectos. |

<a id="outcomes-of-apply"></a>
## Resultados de apply

Un cambio que `apply` no hace tiene uno de los códigos anteriores o uno de estos.
Una escritura fallida puede llevar además un código `gitlab.`.

| Código | Significado |
| --- | --- |
| `blocked.declined` | No se confirmaron los cambios. |
| `destructive.not-allowed` | El grupo tiene cambios destructivos, así que no se aplicó ninguno. |
| `conflict.changed` | GitLab cambió después de mostrar el plan. Planifica de nuevo. |
| `blocked.prerequisite` | No se hizo algo de lo que depende. |
| `unavailable.graphql` | El cambio necesita la API GraphQL, que la instancia no ofrece para ello. |
| `verify.mismatch` | GitLab no tiene el valor que se escribió. |
| `verify.unreadable` | No se pudo releer lo escrito. |
| `bridge.leftover` | La regla se cambió, pero no se pudo quitar su regla temporal. |

<a id="warnings"></a>
## Advertencias

Una advertencia no cambia el código de salida. Va a la salida de error, empezando
por `Warning [code]:`, y en el documento JSON a `warnings`.

| Código | Significado |
| --- | --- |
| `auth.expiring` | El token caduca en menos de 14 días. |
| `instance.unsupported-version` | GitLab es anterior a la versión más antigua admitida. |
| `missing.not-compared` | No se compararon valores: faltan sus variables de entorno. |
| `secret.too-short` | Un valor es demasiado corto para ocultarlo con seguridad. |
| `webhooks.not-compared` | Un webhook quedó fuera del plan: falta su variable de `url_from`. Desde 1.1.0. |
| `environment.inherited-members` | Un grupo de un entorno protegido deja entrar también a los miembros que hereda. |
| `audit.no-rules` | Un grupo auditado no declara ninguna regla. |
| `plan.not-saved` | No se guardó el plan: algo no se pudo leer. |

<a id="failures-of-a-run-or-a-group"></a>
## Fallos de una ejecución o de un grupo

| Código | Salida | Significado |
| --- | --- | --- |
| `usage.unknown-command` | 2 | Comando desconocido o ausente. |
| `usage.unknown-option` | 2 | Opción desconocida. |
| `usage.unused-option` | 2 | El comando no usa la opción, o dos opciones no se combinan. |
| `usage.missing-value` | 2 | A una opción o un comando le falta un valor. |
| `usage.invalid-value` | 2 | No se admite un valor. |
| `usage.repeated-option` | 2 | Una opción se ha indicado dos veces. |
| `usage.invalid-host` | 2 | La dirección no es una URL admitida. |
| `usage.unknown-group` | 2 | `--group` no es un grupo de la política. |
| `usage.unknown-project` | 2 | `--project` no es un proyecto de los grupos seleccionados. |
| `usage.unknown-type` | 2 | `--type` no es un tipo de los grupos seleccionados. |
| `run.unsupported-node` | 2 | Node.js es anterior a la versión 24. |
| `run.stale-build` | 2 | En un checkout del repositorio, `src/` es más reciente que la compilación que ejecuta el comando. |
| `config.unreadable` | 2 | No se puede leer el fichero de política. |
| `config.invalid` | 2 | La política tiene problemas, listados con fichero y línea. |
| `config.host-mismatch` | 2 | El `host` de la política no es la dirección de la ejecución. |
| `config.unknown-project` | 2 | Un proyecto declarado no está en el grupo. |
| `config.unknown-subgroup` | 2 | Un subgrupo declarado no está en el grupo. |
| `init.exists` | 2 | El fichero de `init` ya existe. |
| `init.unwritable` | 2 | No se puede escribir el fichero de `init`. |
| `plan.unwritable` | 2 | No se puede guardar el plan. |
| `plan.invalid` | 2 | El fichero no es un plan guardado. |
| `plan.mismatch` | 2 | El plan guardado es de otra versión, política, instancia o usuario. |
| `plan.expired` | 2 | El plan guardado ha caducado. |
| `plan.stale` | 2 | El plan guardado ya no coincide con GitLab. |
| `auth.missing` | 3 | No hay token. |
| `auth.malformed` | 3 | El token es demasiado corto o tiene caracteres que un token no puede tener. |
| `auth.inactive` | 3 | El token está revocado o ya no está activo. |
| `auth.scope` | 3 | El scope no es suficiente. |
| `gitlab.auth` | 3 | GitLab rechazó el token. |
| `gitlab.forbidden` | 3 | El token no tiene permiso para hacerlo. |
| `gitlab.not-found` | 3 | No encontrado, o el token no puede verlo. |
| `gitlab.moved` | 2 | El proyecto o grupo se ha movido, o la dirección redirige. |
| `gitlab.rate-limit` | 5 | GitLab está limitando las peticiones. |
| `gitlab.unavailable` | 5 | No se pudo conectar con GitLab, o falló. |
| `gitlab.invalid` | 5 | GitLab rechazó la petición. |
| `gitlab.protocol` | 5 | GitLab respondió algo inesperado. |
| `gitlab.unreadable` | 4 | GitLab no devolvió lo que necesita una regla. |
| `run.unexpected` | 5 | Un error inesperado. |

Un único proyecto que no se puede leer pasa a ser una entrada `Not read` y da el
código de salida 4, salvo en caso de token rechazado o de fallo de GitLab. Consulta
[códigos de salida](exit-codes.md).
