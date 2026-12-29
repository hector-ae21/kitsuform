---
title: Revisar un plan
description: Lee los cambios, las marcas de riesgo y las diferencias bloqueadas antes de aplicarlos.
---

```console
kitsuform plan
```

<a id="check-the-coverage-first"></a>
## Comprueba primero la cobertura

Lee los totales al final de cada grupo. Un proyecto que no se pudo leer aparece
bajo `Not read`. Un plan con proyectos sin leer no se puede guardar.

Comprueba el número de proyectos excluidos y omitidos. Debe ser el que esperas.

<a id="then-the-risk-marks"></a>
## Después, las marcas de riesgo

Empieza por `destructive`, sigue con `sensitive` y termina con el resto.

| Marca | Ejemplos |
| --- | --- |
| `destructive` | Borrar una etiqueta, una variable, un webhook o una clave de despliegue. Cambiar un grupo compartido existente. Sobrescribir el valor de una variable o el token de un webhook. `ci.keep_latest_artifact: false`. Quitar un miembro. |
| `sensitive` | Más visibilidad. Dejar de exigir una pipeline correcta o hilos resueltos. Permitir que más personas o claves hagan push, merge o creen etiquetas. Quitar una protección. Un webhook nuevo. |

Un cambio destructivo elimina algo o hace que GitLab descarte datos. `apply`
necesita algo más que un sí para hacerlo.

Las reglas completas están en [comandos](../reference/commands.md#what-a-plan-says).

<a id="then-what-is-blocked"></a>
## Después, lo bloqueado

Una diferencia bloqueada no se aplica. Su [código](../reference/codes.md) dice por
qué. `unavailable.setting` suele indicar que el rol del token es demasiado bajo.

<a id="keep-what-you-reviewed"></a>
## Conserva lo que revisaste

*Disponible desde 0.2.0.*

```console
kitsuform plan --out plan.json --expires-in 30
kitsuform apply --plan plan.json
```

`apply --plan` vuelve a leer GitLab y planifica de nuevo. Si cambia un cambio o
una diferencia bloqueada, no se aplica nada y el código de salida es `2`. Sigue
preguntando antes de escribir.

El fichero contiene nombres y ajustes de tus proyectos. Guárdalo con la misma
reserva que los proyectos. Nunca contiene el token ni un secreto. En Linux y macOS
solo su propietario puede leerlo. Windows ignora eso, así que guárdalo en una
carpeta que solo tú puedas leer.
