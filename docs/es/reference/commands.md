---
title: Comandos
description: Todos los comandos y opciones de Kitsuform, y qué informan un plan y un apply.
---

Solo `apply` cambia algo en GitLab.

| Comando | Qué hace | Disponible desde |
| --- | --- | --- |
| `kitsuform plan` | Muestra lo que difiere de la política. | 0.1.0 |
| `kitsuform apply` | Planifica, pregunta, cambia GitLab y lo vuelve a leer. | 0.2.0 |
| `kitsuform audit` | Informa de los proyectos que incumplen las reglas `audit` de su grupo. | 0.1.0 |
| `kitsuform config validate` | Comprueba la política. No necesita token ni contacta con nada. | 0.1.0 |
| `kitsuform inspect config` | Muestra lo que se aplica a un grupo o proyecto. No contacta con nada. | 0.3.0 |
| `kitsuform init` | Escribe una política a partir de lo que un grupo tiene ahora. | 0.3.0 |
| `kitsuform inspect instance` | Muestra la versión y la edición de GitLab y los datos del token. | 0.1.0 |

`--help` (`-h`) y `--version` (`-v`) funcionan en todas partes. *Desde 1.3.0*, sin ningún
argumento, `kitsuform` muestra la misma ayuda que `--help` y sale con 0. Una opción que un
comando no usa es un error.

<a id="options"></a>
## Opciones

| Opción | Comandos | Significado |
| --- | --- | --- |
| `--config <file>` | `plan`, `apply`, `audit`, `config validate`, `inspect config` | Fichero de política. Por defecto, `kitsuform.yml`. |
| `--host <url>` | `plan`, `apply`, `audit`, `inspect instance`, `init` | Dirección de la instancia. |
| `--group <path>` | `plan`, `apply`, `audit` | Solo este grupo declarado. Se puede repetir. |
| `--group <path>` | `inspect config`, `init` | El grupo, por su ruta completa. Una sola vez. |
| `--project <path>` | `plan`, `apply`, `audit` | Solo este proyecto, por su ruta bajo el grupo o su ruta completa. No se compara ningún grupo. |
| `--project <path>` | `inspect config` | El proyecto, por su ruta completa. |
| `--type <name>` | `plan`, `apply`, `audit` | Solo los proyectos declarados con este tipo. No se compara ningún grupo. |
| `--concurrency <n>` | `plan`, `apply`, `audit`, `init` | Peticiones simultáneas, de 1 a 16. Por defecto, 4. |
| `--format text\|json` | todos salvo `init` | Formato de salida. Por defecto, `text`. |
| `--out <file>` | `plan` | Guarda el plan en un fichero. Desde 0.2.0. |
| `--out <file>` | `init` | Escribe la política en un fichero que aún no existe. |
| `--expires-in <minutes>` | `plan` | Con `--out`: cuántos minutos es válido, de 1 a 10080. Por defecto, 60. Desde 0.2.0. |
| `--plan <file>` | `apply` | Aplica un plan guardado. No se combina con `--group`, `--project`, `--type` ni `--rotate-secrets`. |
| `--rotate-secrets` | `plan`, `apply` | Escribe también las variables ocultas y los tokens de webhooks, que no se pueden comparar. Desde 0.4.0. |
| `--allow-missing-values` | `plan` | No compara los valores cuya variable de entorno no existe. Un webhook cuya variable de `url_from` no existe queda fuera del plan. No se combina con `--out`. Desde 0.4.0. |
| `--yes` | `apply` | No preguntar. |
| `--allow-destructive` | `apply` | Aplicar también los cambios destructivos. |

El token se lee de `KITSUFORM_TOKEN` o, en su defecto, de `GITLAB_TOKEN`. Cuando
caduca en menos de 14 días se escribe un aviso en la salida de error.

Para una instancia con su propia autoridad certificadora, define
`NODE_EXTRA_CA_CERTS` con la ruta de su fichero PEM.

La dirección sale de `--host`, `KITSUFORM_HOST`, `CI_SERVER_URL` o
`https://gitlab.com`, en ese orden.

## inspect config

*Disponible desde 0.3.0.*

```bash
kitsuform inspect config --project my-company/platform/api
kitsuform inspect config --group my-company/platform
```

Muestra cada clave gestionada de un proyecto, o de un grupo o subgrupo declarado,
con su valor, la capa que gana (`defaults`, `types.<name>`, `projects.<path>`,
`group` o `subgroups.<path>`) y el fichero y la línea. El tipo de un proyecto es el
que le da la política, así que no se contacta con GitLab ni se necesita token. Las
listas se muestran enteras; los miembros y grupos compartidos, uno a uno.

## init

*Disponible desde 0.3.0.*

```bash
kitsuform init --group my-company --out kitsuform.yml
```

Lee el grupo, sus subgrupos y sus proyectos, y escribe una política cuyo plan está
vacío. Consulta [adoptar un grupo existente](../guides/adopt-a-group.md) para saber
qué escribe y qué omite.

<a id="what-a-plan-says"></a>
## Qué dice un plan

- **Cambio**: algo que crear, actualizar o borrar. Se marcan como `sensitive` los
  cambios que amplían la visibilidad, tocan los forks, las solicitudes de acceso o
  los jobs públicos, dejan de exigir una pipeline correcta o hilos resueltos,
  permiten a más personas o claves hacer push, merge o crear etiquetas, o quitan
  una protección. También una protección de rama nueva que permite force push, y
  una regla nueva de rama o etiqueta que deja pasar más que otra existente que
  puede coincidir con los mismos nombres, cuando alguna tiene comodín. Borrar una
  label es `destructive`: GitLab la quita además de las incidencias y merge
  requests, y no la conserva. También lo es cambiar un grupo compartido existente,
  que primero lo elimina. Y `ci.keep_latest_artifact: false`: los últimos
  artefactos caducan entonces como los demás y GitLab los borra. Igual que quitar
  una variable, un webhook o una clave de despliegue, y sobrescribir el valor de
  una variable o el token de un webhook.
- **Bloqueado**: una diferencia que no se puede aplicar. Consulta los
  [códigos](codes.md). Desde 0.5.0, `conflict.rule-type`, `conflict.not-member` y
  `unknown.branch` vienen de las aprobaciones y los entornos. Un usuario que GitLab
  no conoce es `unknown.user`, y un grupo que el token no ve es `unknown.group`.
- **No leído**: un proyecto que no se pudo leer.
- **Omitido**: un proyecto archivado, marcado para borrar o con `manage: false`.
- **Excluido**: proyectos que deja fuera `exclude`. Solo se muestra cuántos son.

<a id="what-apply-says"></a>
## Qué dice apply

*Disponible desde 0.2.0.*

Cada cambio termina en un resultado: `applied`, `failed` o `blocked`, con un `code`
y un `reason` en los dos últimos. Consulta
[cómo se aplican los cambios](apply-behavior.md).
