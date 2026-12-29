---
title: Secretos
description: Cómo va un secreto del entorno a GitLab, cómo se compara sin mostrarlo y dónde no aparece nunca.
nav: Tratamiento de secretos
---

Dos familias necesitan secretos: las variables de CI/CD y los webhooks, por sus
tokens y, desde 1.1.0, por una dirección que es en sí un secreto. La política da el
nombre de una variable de entorno, con `value_from`, `token_from` o `url_from`. No
puede nombrar las dos variables que contienen el token de Kitsuform.

![Diagrama de estados de un secreto nombrado en la política, leído del entorno, comparado si GitLab lo devuelve y enviado solo si difiere, es nuevo o rota](../../../_assets/diagrams/secret-lifecycle.svg)

[Abrir el código PlantUML](../../../_assets/diagrams/sources/secret-lifecycle.puml)

<a id="comparing"></a>
## Comparación

| Lo que devuelve GitLab | Lo que hace Kitsuform |
| --- | --- |
| El valor de una variable | Compara los resúmenes criptográficos de ambos valores y solo muestra que difieren |
| Nada, porque la variable está oculta | No dice nada sobre el valor y lo escribe cuando se pasa `--rotate-secrets` |
| Si un webhook tiene token | Escribe el token cuando no tiene ninguno, o cuando se pasa `--rotate-secrets` |
| La dirección de un webhook | Busca exactamente el valor de `url_from` y crea un webhook nuevo cuando ninguno lo tiene |

Escribir otro valor sobre uno existente es `destructive`, porque GitLab no
conserva el anterior.

<a id="without-the-values"></a>
## Sin los valores

| Opción | Una variable de entorno que falta |
| --- | --- |
| Ninguna | La diferencia queda bloqueada con `missing.value` |
| `--allow-missing-values`, solo para `plan` | El valor no se compara, y el plan dice cuántos no se compararon. Un webhook cuya variable de `url_from` falta queda fuera, con el aviso `webhooks.not-compared` |

La segunda forma permite que un trabajo que no tiene ningún secreto planifique una
merge request. Un plan así no se puede guardar.

<a id="scoped-variables-of-a-group"></a>
## Variables de grupo con ámbito

GitLab puede aceptar una variable de un grupo y descartar su ámbito de entorno, lo
que daría el valor a todos los entornos. Por eso el valor no va en la primera
petición:

![Diagrama de secuencia que crea la variable con un valor provisional aleatorio, comprueba el ámbito que dio GitLab y solo entonces escribe el valor](../../../_assets/diagrams/scoped-variable.svg)

[Abrir el código PlantUML](../../../_assets/diagrams/sources/scoped-variable.puml)

En Community Edition la variable se crea con su valor de una vez. Una ejecución que
se interrumpe a la fuerza a mitad deja un valor provisional, no el secreto. Los
[límites](../verification/risks-and-limits.md#limits) dicen cuándo lo advierte el
siguiente plan.

<a id="where-a-secret-does-not-appear"></a>
## Dónde no aparece un secreto

| Lugar | Cómo se deja fuera |
| --- | --- |
| Salida de texto y JSON, y salida de error | El token y cada valor leído se sustituyen por `[redacted]` en el texto libre |
| Plan guardado | No se escribe un plan cuyos textos contengan alguno |
| Errores sobre variables, webhooks y claves de despliegue | No se cita lo que respondió GitLab |
| URL de un webhook | Se muestra sin lo que no parece una palabra corriente. Si viene de `url_from`, solo se muestra el nombre de la variable |
| Resultado de la biblioteca | La misma ocultación que en la salida |

Un valor de menos de 8 caracteres produce el aviso `secret.too-short`. Uno de menos
de 4 no se sustituye, porque también se encontraría en texto corriente.

<a id="evidence"></a>
## Evidencia

- [`src/config/secrets.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/secrets.ts), [`src/resources/variables/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/variables/adapter.ts), [`src/resources/variables/scoped-create.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/variables/scoped-create.ts), [`src/resources/webhooks/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/webhooks/adapter.ts), [`src/report/conceal.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/report/conceal.ts)
- [`secrets.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/secrets.test.ts): "no command shows a secret when GitLab accepts everything"
- [`secrets.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/secrets.test.ts): "a saved plan and a failed library call hold no secret"
- [`families.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/families.test.ts): "a hidden value is written when it is created or rotated"
- [`scoped-variable.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/scoped-variable.test.ts): "the value goes to a scoped group variable only once GitLab shows the scope"
- [`webhook-url-from.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/webhook-url-from.test.ts): "no command, format or file shows any part of an address from url_from"
