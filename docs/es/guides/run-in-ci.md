---
title: Ejecutar en GitLab CI/CD
description: Planifica en las merge requests, aplica en la rama por defecto y guarda cada token donde está a salvo.
---

*El componente de plan está disponible desde 0.4.0. El job de apply necesita 0.2.0
o posterior.*

Tres jobs cubren las necesidades habituales: un plan en cada merge request, un
apply en la rama por defecto y un [apply programado](correct-drift.md).

El componente y el apply programado se ejecutaron en pipelines reales en un GitLab
19.7 local, con Kitsuform 0.4.0.

## Tokens

| Variable | La usan | Ámbito | Cómo guardarla |
| --- | --- | --- | --- |
| `KITSUFORM_TOKEN` del plan | merge requests | `read_api` | enmascarada |
| `KITSUFORM_TOKEN` del apply | rama por defecto, programación | `api` | enmascarada, protegida, limitada a un entorno |
| `KITSUFORM_COMMENT_TOKEN` | merge requests, opcional | `api` | enmascarada, con el rol más bajo que pueda comentar |

Un job ejecuta el código y la configuración de su rama. Quien pueda hacer push a
una merge request puede cambiar `.gitlab-ci.yml` y hacer que el job imprima o
envíe cualquier variable que reciba.

- **Nunca des un token que escriba a un job de una merge request.** Declara el
  token del apply como variable protegida, para que solo lo reciban las pipelines
  de ramas protegidas.
- **No expongas el token de lectura a los forks.** Un token `read_api` de un grupo
  lo lee todo, incluidos los valores de sus variables. Deja desactivado el ajuste
  que ejecuta las pipelines de forks en el proyecto padre, y no las lances a mano
  sin leer los cambios.
- `KITSUFORM_COMMENT_TOKEN` puede escribir, y las pipelines de merge request lo
  reciben. Entrégalo solo si confías en todos los que pueden hacer push al
  proyecto, con un token de acceso de proyecto de rol Reporter como máximo, que no puede cambiar ajustes.

<a id="secrets-of-the-policy"></a>
## Secretos de la política

Los secretos que la política nombra con `value_from`, `url_from` y `token_from`
pertenecen a los jobs que la aplican, y solo a ellos. **Decláralos como variables protegidas.
Nunca los pongas al alcance de jobs de merge request**: quien haga push a la rama
puede imprimirlos. El plan de una merge
request se ejecuta sin ellos, con `--allow-missing-values`, y dice cuántos valores no
comparó. Un webhook cuya variable de `url_from` no existe no forma parte de ese
plan: un aviso, en el log del job y en el comentario, nombra cada uno. Disponible
desde 1.1.0.

Quien pueda cambiar la política que se aplica puede hacer que cualquier variable
del job de apply se envíe a GitLab como valor de una variable, o a cualquier
dirección como token de un webhook, o que se use como dirección de uno. Protege la rama por defecto y revisa sus
cambios.

<a id="plan-in-merge-requests"></a>
## Plan en las merge requests

El componente es
[`templates/plan.yml`](https://github.com/hector-ae21/kitsuform/blob/v1.3.0/templates/plan.yml).
Instala el paquete en un directorio propio, ejecuta `plan --allow-missing-values`,
imprime los recuentos y los avisos, guarda el JSON como artefacto y falla cuando el
código de salida es 2 o mayor. Los cambios pendientes, código de salida 1, no lo hacen
fallar.

En GitLab.com, inclúyelo desde el
[catálogo de CI/CD](https://gitlab.com/explore/catalog/hectorlazaroarrechea/kitsuform):

```yaml title=".gitlab-ci.yml" file="_examples/ci/plan-catalog.gitlab-ci.yml"
include:
  - component: gitlab.com/hectorlazaroarrechea/kitsuform/plan@1.3.0
    inputs:
      config: kitsuform.yml
```

El catálogo de GitLab.com solo sirve allí. GitLab incluye un componente desde un
proyecto de la misma instancia, así que en otra instancia copia primero allí el
repositorio de Kitsuform. Después:

```yaml title=".gitlab-ci.yml" file="_examples/ci/plan-include.gitlab-ci.yml"
include:
  - component: $CI_SERVER_FQDN/<group>/kitsuform/plan@<version>
    inputs:
      config: kitsuform.yml
```

También puedes incluir el propio fichero con `include: remote`, o copiar el job.

| Entrada | Valor por defecto | Significado |
| --- | --- | --- |
| `stage` | `test` | Etapa del job. |
| `config` | `kitsuform.yml` | Fichero de política. |
| `version` | `1.3.0` | Versión del paquete. |
| `image` | Node 24, fijada por digest | Imagen del job. |
| `args` | ninguno | Otras opciones de `plan`, separadas por espacios. Las comillas no se interpretan. |

`npm install` no recibe más variables del job que `PATH`, `HOME` y las de un proxy,
de un registro y de una autoridad certificadora (`NODE_EXTRA_CA_CERTS` y el
`cafile` de npm). Consulta
[autoridad certificadora privada](private-certificate-authority.md).

Con `KITSUFORM_COMMENT_TOKEN` definido, una pipeline de merge request escribe un
comentario y lo actualiza en las siguientes. Muestra primero los cambios
destructivos, después los sensibles, los avisos, el resto y lo bloqueado o fallido. Cuando no
cabe, dice cuántas líneas faltan.

<a id="the-artifact"></a>
### El artefacto

El artefacto contiene nombres y ajustes de los grupos, así que solo pueden
descargarlo los miembros con rol Developer o superior. Está configurado para
caducar en una semana, pero GitLab conserva por defecto los artefactos de la última
pipeline de cada rama y de la última correcta. Para que caduquen, desmarca **Keep
artifacts from most recent successful jobs** en los ajustes de CI/CD del proyecto.

**En un proyecto público**, y en uno cuyas pipelines pueda ver cualquiera, no
planifiques grupos privados: los logs de los jobs y el comentario los lee quien lea
el proyecto.

<a id="apply-on-the-default-branch"></a>
## Apply en la rama por defecto

```yaml title=".gitlab-ci.yml" file="_examples/ci/apply.gitlab-ci.yml"
kitsuform-apply:
  image: node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f
  environment: governance
  resource_group: governance
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH && $CI_PIPELINE_SOURCE == "push"
      when: manual
  script:
    - npm install --global --ignore-scripts @hector21/kitsuform@1.3.0
    - kitsuform apply --yes
```

Protege el entorno `governance`, para que solo puedan lanzar el job quienes puedan
cambiar los grupos, y limita a él la variable `KITSUFORM_TOKEN` de ámbito `api`.

<a id="apply-with-the-container-image"></a>
### Apply con la imagen de contenedor

*Disponible desde 1.2.0.* El job puede ejecutarse en la imagen de Kitsuform, así que
no instala nada. Vacía el punto de entrada de la imagen para que el job pueda
ejecutar su script:

```yaml title=".gitlab-ci.yml"
kitsuform-apply:
  image:
    name: ghcr.io/hector-ae21/kitsuform:1.3.0
    entrypoint: [""]
  environment: governance
  resource_group: governance
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH && $CI_PIPELINE_SOURCE == "push"
      when: manual
  script:
    - kitsuform apply --yes
```

El entorno y el token se protegen como en el job anterior.
