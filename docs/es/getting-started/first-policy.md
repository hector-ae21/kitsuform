---
title: Escribir la primera política
description: Crea una política de Kitsuform a partir de lo que un grupo tiene ahora, o escribe una pequeña a mano.
---

La política es un fichero llamado `kitsuform.yml`. Elige una de estas dos vías.

<a id="from-what-the-group-has-now"></a>
## A partir de lo que el grupo tiene ahora

*Disponible desde 0.3.0.*

```console
kitsuform init --group my-company --out kitsuform.yml
```

`init` lee el grupo, sus subgrupos y sus proyectos, y escribe una política cuyo
plan está vacío. Nunca escribe miembros, variables, webhooks ni claves de
despliegue. Nunca sobrescribe un fichero. Consulta
[adoptar un grupo existente](../guides/adopt-a-group.md).

<a id="by-hand"></a>
## A mano

Usa la ruta completa de tu grupo en lugar de `my-company`.

```yaml title="kitsuform.yml"
version: 1
groups:
  my-company:
    audit:
      require_description: true
    exclude: [sandbox/**]
    defaults:
      merge:
        method: ff
        pipelines_must_succeed: true
        delete_source_branch: true
      features:
        wiki: disabled
```

Comprueba el fichero. No necesita token ni contacta con nada.

```console
kitsuform config validate
```

Todos los problemas se muestran a la vez, con fichero y línea. La
[referencia del fichero de política](../reference/policy-file.md) tiene todas las
claves.

A continuación, [ejecuta el primer plan](first-plan.md).
