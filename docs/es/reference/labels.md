---
title: Etiquetas de incidencias (labels)
description: Claves de las labels de un proyecto, renombrado y colores.
nav: Etiquetas de incidencias
---

*Disponible desde 0.2.0.*

`labels` es una lista, escrita en `defaults`, en un tipo o en un proyecto. Una capa
posterior sustituye la lista entera, y `null` la quita. Lo que la lista no nombra se
deja como está.

```yaml
defaults:
  labels:
    - name: defect
      color: "#d9534f"
      description: Something is broken
      renamed_from: bug
```

Solo se gestionan las labels del proyecto. Una que ya tiene un grupo superior se
informa como bloqueada: cámbiala en el grupo. `renamed_from` renombra una label y la
mantiene en sus incidencias y merge requests. Los colores se comparan tras convertir
los nombres y las formas cortas a `#rrggbb`. Borrar una label es `destructive`.

| Clave | Valores | Significado |
| --- | --- | --- |
| `name` | texto | Nombre, sin comas. |
| `color` | texto | `#RGB`, `#RRGGBB` o un nombre de color CSS. |
| `description` | texto, máximo 255 caracteres | Descripción. |
| `renamed_from` | texto | El nombre anterior, para renombrar esa label en lugar de crear otra. |
| `state` | `present`, `absent` | `absent` la quita. Por defecto, `present`. |
