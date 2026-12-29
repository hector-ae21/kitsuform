---
title: Compatibilidad
description: Versiones de Node.js y GitLab, qué se bloquea dónde y qué se mantiene en 1.x.
---

| Requisito | Versión |
| --- | --- |
| Node.js | 24 o posterior, para el paquete de npm |
| GitLab | 18.0.0 o posterior |

Desde 1.2.0, los [ejecutables y la imagen de contenedor](../getting-started/install.md)
funcionan sin Node.js instalado. Los ejecutables son para Linux, macOS y Windows en x64 y
arm64; los de Linux necesitan
[glibc 2.28 o posterior y `libstdc++`](../getting-started/install.md#linux-executables). La imagen es
para `linux/amd64` y `linux/arm64`.

No se detiene una instancia anterior: cada ejecución avisa con
`instance.unsupported-version`. Un ajuste que una instancia no devuelve se informa
como bloqueado (`unavailable.setting`), no se supone. Lo mismo ocurre con lo que
una instancia aceptaría y después ignoraría:

| Qué | Dónde |
| --- | --- |
| Claves de despliegue en una regla de rama que aún no existe | Community Edition anterior a 18.11, y una edición desconocida anterior a 18.11 |
| El evento `milestones` de un webhook | Proyectos anteriores a 18.2, grupos anteriores a 18.3 |
| Un ámbito de entorno en una variable de CI/CD de grupo nueva | Enterprise Edition sin GitLab Premium, y una edición desconocida sin él |
| Webhooks de un grupo, reglas de push, aprobaciones, reglas de aprobación, entornos protegidos, y usuarios, grupos o varios roles en las protecciones | Una instancia que declara no tener licencia (plan `free`, desde 19.6) |
| Una variable de CI/CD oculta nueva | Anterior a 18.0.0 |

Antes de 19.6, y donde GitLab no nombra ningún plan, como en GitLab.com, la falta
de licencia solo se ve cuando GitLab rechaza lo que la necesita. Una variable de
grupo nueva con ámbito no depende de eso: su valor
[solo se envía cuando se muestra el ámbito](../guides/secrets.md#cicd-variables).

Cuando no se puede leer la versión, las claves de despliegue (salvo que la edición
sea Enterprise), el evento `milestones` y las variables ocultas se bloquean como en
una antigua.

GitLab anterior a 19.0 no dice si un webhook tiene token, así que ahí no se detecta
un token borrado a mano.

Kitsuform se midió contra GitLab Community Edition 18.0.0, 18.8.11 y 19.7.0, y
contra Enterprise Edition 18.0.0 y 19.7.0 sin licencia.

Una ejecución programada comprueba Kitsuform cada mes contra la Community Edition
de GitLab más reciente y contra la más antigua admitida.

<a id="what-stays-the-same-in-1x"></a>
## Lo que se mantiene en 1.x

Una nueva versión menor o de parche de `1.x` no rompe nada de lo que figura aquí.
Un cambio que lo rompiera espera a la siguiente versión mayor.

| Contrato | En qué puedes confiar |
| --- | --- |
| Fichero de política, `version: 1` | Un fichero que carga sigue cargando y significa lo mismo. Las claves nuevas son opcionales. |
| Comandos y opciones | Se mantienen los nombres, valores admitidos, valores por defecto, límites y variables de entorno que leen. |
| Códigos de salida | Del `0` al `5` conservan su significado, y cada situación conserva su código. |
| [Códigos de diagnóstico](../reference/codes.md), como `config.invalid` | Un código no se elimina ni se reutiliza para otra cosa. |
| Salida JSON, `schemaVersion: 1` | Un campo conserva su nombre, tipo y significado, y una lista de valores permanece cerrada, salvo `code`. |
| Plan guardado, `schemaVersion: 1` | Se mantienen los campos de [`plan.schema.json`](https://github.com/hector-ae21/kitsuform/blob/v1.3.1/schema/plan.schema.json). Un plan guardado de 1.0 se sigue leyendo y validando, y solo lo aplica la versión que lo escribió. |
| [Biblioteca](../reference/api.md) | Lo que exporta la raíz del paquete conserva su nombre, sus argumentos y lo que devuelve. De un `Config`, solo `version`, `path`, `hosts` y `sources` son para quien llama: devuelve el objeto tal cual. |
| Componente de CI/CD | Sus entradas se mantienen, y una nueva es opcional. Se mantienen los valores por defecto de `stage`, `config` y `args`. |
| Token | `read_api` basta para leer y `apply` necesita `api`. |

Los contratos están registrados como ficheros en [`test/fixtures/contract/1.0`](https://github.com/hector-ae21/kitsuform/tree/v1.3.1/test/fixtures/contract/1.0),
y un test compara cada cambio con ellos.

Desde 1.3.0, ejecutar sin argumentos muestra la ayuda con el código de salida `0`; antes era un
error de uso, `2`.

<a id="what-can-be-added"></a>
### Qué se puede añadir

Una versión menor puede añadir claves, comandos, opciones, campos de salida,
códigos, entradas del componente, exportaciones y miembros de un tipo que devuelve
Kitsuform. Un programa que lea la salida debe ignorar los campos que no conozca y
tratar un código desconocido según el código de salida. Los esquemas publicados
rechazan campos desconocidos, así que valida un documento con el esquema de la
versión que lo escribió.

<a id="what-is-not-covered"></a>
### Qué no está cubierto

- **El texto escrito para personas**: mensajes, motivos, advertencias, la salida de
  texto y su formato. En un script, usa `--format json` y los códigos.
- **Aplicar un plan guardado con otra versión.** La versión que guardó un plan es la
  que lo aplica; cualquier otra lo lee y lo rechaza con `plan.mismatch`.
- **Qué peticiones se envían a GitLab**, cuántas y en qué orden.
- **Los ficheros del paquete** que la raíz del paquete no exporta.
- **Lo que decide GitLab.** Cuando GitLab elimina o cambia un ajuste, Kitsuform lo
  refleja en una versión menor, y el registro de cambios lo dice.

Pueden llegar tres cambios más sin una versión mayor:

- **Una corrección de seguridad** puede rechazar algo que se aceptaba cuando
  aceptarlo es el problema.
- **Una corrección de errores** puede cambiar un resultado que contradecía la
  documentación.
- **Una versión de Node.js o GitLab** puede dejar de estar admitida en una versión
  menor cuando su fabricante deja de mantenerla. El registro de cambios lo dice.

<a id="how-something-is-retired"></a>
### Cómo se retira algo

1. Una versión menor lo anuncia en el registro de cambios y, cuando puede, avisa al
   usarlo. Sigue funcionando.
2. La siguiente versión mayor puede eliminarlo. El registro de cambios dice qué usar
   en su lugar.

<a id="support-of-versions"></a>
## Soporte de versiones

La `1.x` más reciente recibe funciones y correcciones, desde la rama `v1.x`. `0.x`
ya no recibe correcciones: [actualiza a 1.0](upgrading.md). Una política escrita
para `0.5` sigue funcionando. [SECURITY.md](https://github.com/hector-ae21/kitsuform/blob/v1.3.1/.github/SECURITY.md)
dice qué versiones están admitidas.

## GitLab Premium

Las [reglas de push, aprobaciones y entornos protegidos](../guides/approvals-and-environments.md),
y los usuarios o grupos en ramas y etiquetas protegidas, necesitan GitLab Premium.
Se desarrollaron con la referencia de la API de GitLab 19.7 y se probaron en GitLab
EE 19.7 sin licencia y contra un sustituto local de los endpoints Premium, no en
Premium.

El [componente de CI/CD](../guides/run-in-ci.md) y el
[apply programado](../guides/correct-drift.md) se ejecutaron en pipelines reales en
un GitLab 19.7 local, con Kitsuform 0.4.0. En GitLab.com, el componente está en el
[catálogo de CI/CD](https://gitlab.com/explore/catalog/hectorlazaroarrechea/kitsuform).

<a id="the-role-of-the-token"></a>
## El rol del token

Usa un token de acceso de grupo con el rol `Maintainer`. El scope `read_api` basta
para leer; `apply` necesita `api`. Medido con tokens de grupo del scope `read_api`:
un token Guest, Reporter o Developer no recibe los ajustes de CI, así que todo lo
que hay bajo `ci` se informa como bloqueado, y un Guest recibe aún menos. Un token
Maintainer recibe todos los ajustes de un proyecto.

Cambiar los ajustes, miembros, grupos compartidos o variables de un grupo necesita
el rol `Owner`.

<a id="editions"></a>
## Ediciones

En Community Edition no están disponibles `merge.merged_results_pipelines` ni
`merge.merge_trains`, ni tampoco los webhooks de un grupo ni nada de lo que figura
en GitLab Premium. Las variables de CI/CD de grupos y proyectos, con ámbitos de
entorno e incluidas las ocultas, sí funcionan.
