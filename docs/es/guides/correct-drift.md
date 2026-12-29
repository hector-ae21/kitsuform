---
title: Corregir desviaciones con una programación
description: Ejecuta apply desde una pipeline programada para que los grupos sigan como dice la política.
---

*Disponible desde 0.2.0.*

Una pipeline programada en la rama por defecto mantiene los grupos como dice la
política, los cambie quien los cambie. Se ejecutó en pipelines reales en un GitLab
19.7 local, con Kitsuform 0.4.0.

1. Añade el job siguiente a `.gitlab-ci.yml`.
2. Declara `KITSUFORM_TOKEN` con ámbito `api` como variable protegida y
   enmascarada, limitada al entorno `governance`.
3. Crea una programación de pipeline en la rama por defecto.

```yaml title=".gitlab-ci.yml" file="_examples/ci/enforce.gitlab-ci.yml"
kitsuform-enforce:
  image: node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f
  environment: governance
  resource_group: governance
  rules:
    - if: $CI_PIPELINE_SOURCE == "schedule"
  script:
    - npm install --global --ignore-scripts @hector21/kitsuform@1.3.1
    - kitsuform apply --yes
```

Declara también como variables protegidas los
[secretos de la política](secrets.md).

<a id="destructive-changes"></a>
## Cambios destructivos

Sin `--allow-destructive`, un grupo que tenga algún cambio destructivo no se toca
en absoluto y el job falla con el código de salida 4. Eso incluye una variable
cuyo valor alguien cambió. Añade la opción solo si la programación debe reponer
ese tipo de cosas.

<a id="read-a-failed-job"></a>
## Leer un job fallido

Cada cambio termina como `applied`, `failed` o `blocked`. Un cambio que no se
puede aplicar mantiene el job en fallo hasta que corrijas la política o GitLab.
Consulta los [códigos de salida](../reference/exit-codes.md) y los
[códigos](../reference/codes.md).

Para informar de la desviación sin cambiar nada, ejecuta `kitsuform plan`.
Termina con 1 cuando hay cambios pendientes.
