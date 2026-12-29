---
title: Aplicar el primer cambio
description: Aplica un plan después de leerlo y comprueba el resultado de cada cambio.
---

*Disponible desde 0.2.0.*

`apply` necesita un token con el ámbito `api`.

```console
kitsuform apply
```

1. Construye el mismo plan que `plan` y lo muestra.
2. Pregunta. La respuesta por defecto es no.
3. Vuelve a leer cada familia justo antes de escribirla.
4. Escribe, vuelve a leer y compara cada valor.

Cada cambio termina como `applied`, `failed` o `blocked`. No se deshace nada. Si
queda algo, ejecuta `plan` para verlo y `apply` para continuar.

Para revisar ahora un plan y aplicar después exactamente ese, guárdalo:

```console
kitsuform plan --out plan.json
kitsuform apply --plan plan.json
```

Un plan guardado es válido durante 60 minutos por defecto.

Los cambios destructivos necesitan un paso más: escribe la ruta de su grupo
cuando se te pida, o pasa `--allow-destructive`.

Ejecuta `kitsuform plan` otra vez. Un código de salida `0` significa que GitLab
coincide con la política.
