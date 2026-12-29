---
title: Códigos de salida
description: Qué significa cada código de salida de Kitsuform y cuál prevalece.
---

| Código | Significado |
| --- | --- |
| 0 | No hay nada que hacer, o `apply` hizo todos los cambios. |
| 1 | Hay cambios pendientes o hallazgos de auditoría, o no se confirmaron los cambios. |
| 2 | Uso o política incorrectos, o se ha movido un proyecto o grupo. |
| 3 | Autenticación o permisos: sin token, token rechazado o un grupo que no puede ver. |
| 4 | Algo está bloqueado o no se pudo leer, y no ocurrió nada peor. |
| 5 | GitLab falló: inalcanzable, errores, límite de peticiones o una respuesta inesperada. |

Desde 1.3.0, ejecutar sin argumentos muestra la ayuda con el código de salida 0; antes era un
uso incorrecto, 2. Las opciones sin un comando siguen siendo un uso incorrecto.

Cuando se dan varios, gana el primero de 5, 3, 2, 4, 1, 0.

En una pipeline, el [componente de plan](../guides/run-in-ci.md) hace fallar el job
a partir de 2.
