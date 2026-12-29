---
title: Ajustes compartidos
description: Mantén las reglas comunes en un fichero e impórtalo.
---

Un preset es un fichero de política. Se fusiona antes que el fichero que lo
importa, así que gana el que importa.

<a id="configuration"></a>
## Configuración

```yaml title="kitsuform.yml" file="_examples/shared-presets/kitsuform.yml"
version: 1
imports: [presets/base.yml]
groups:
  example-group:
    defaults:
      features:
        wiki: enabled
  example-labs:
    defaults:
      merge:
        squash: always
```

```yaml title="presets/base.yml" file="_examples/shared-presets/presets/base.yml"
version: 1
groups:
  example-group:
    defaults:
      features:
        wiki: disabled
      merge:
        pipelines_must_succeed: true
  example-labs:
    defaults:
      features:
        wiki: disabled
```

<a id="result"></a>
## Resultado

`example-group` mantiene la wiki activada y exige una pipeline correcta.
`example-labs` desactiva la wiki y hace siempre squash. Las importaciones deben
quedar dentro del directorio del fichero de entrada.
