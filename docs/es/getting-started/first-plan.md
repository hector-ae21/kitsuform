---
title: Ejecutar el primer plan
description: Compara GitLab con tu política y lee el resultado. Planificar solo lee.
---

```console
kitsuform plan
```

`plan` lee todos los proyectos de los grupos declarados y de sus subgrupos. No
cambia nada.

El resultado contiene, para cada grupo:

- **Cambios**: algo que crear, actualizar o borrar, con el valor actual y el
  deseado. Algunos van marcados como `sensitive` o `destructive`.
- **Bloqueados**: una diferencia que no se puede aplicar, con un código y un
  motivo.
- **No leídos**: un proyecto que no se pudo leer.
- **Omitidos**: un proyecto archivado, marcado para borrar o con
  `manage: false`.
- El número de proyectos que deja fuera `exclude`.

El código de salida es `0` cuando no hay nada que hacer y `1` cuando hay cambios
pendientes. Consulta los [códigos de salida](../reference/exit-codes.md).

Para limitar una ejecución, usa `--group`, `--project` o `--type`.

`audit` informa de los proyectos que incumplen las reglas `audit` de su grupo.
También se limita a leer.

```console
kitsuform audit
```

Lee [revisar un plan](../guides/review-a-plan.md) antes de aplicar.

A continuación, [aplica el primer cambio](first-apply.md).
