---
title: Política mínima
description: La política de Kitsuform útil más pequeña.
---

Esta política gestiona un solo ajuste en todos los proyectos del grupo. Todo lo
demás no se gestiona.

<a id="configuration"></a>
## Configuración

```yaml title="kitsuform.yml" file="_examples/minimal/kitsuform.yml"
version: 1
groups:
  example-group:
    defaults:
      features:
        wiki: disabled
```

<a id="adapt-and-review"></a>
## Adaptar y revisar

1. Sustituye `example-group` por la ruta completa de tu grupo.
2. Ejecuta `kitsuform config validate` y después `kitsuform plan`.
3. Los proyectos que ya tienen la wiki desactivada no producen ningún cambio.
