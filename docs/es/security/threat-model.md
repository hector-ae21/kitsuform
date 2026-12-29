---
title: Modelo de amenazas
description: Qué protege Kitsuform, en quién confía, qué rechaza y qué no cubre.
---

<a id="what-is-protected"></a>
## Qué se protege

- El token con el que se ejecuta Kitsuform.
- Los secretos que nombra la política: valores de variables de CI/CD, y tokens y
  direcciones de webhooks.
- La configuración de los grupos: cambios que nadie revisó y pérdidas que no se
  pueden deshacer.

<a id="who-is-trusted"></a>
## En quién se confía

- **La persona o el job que ejecuta Kitsuform**, y su máquina. El token y los
  secretos están en el entorno.
- **Quien escriba la política que se aplica.** La política decide adónde van los
  secretos: puede nombrar cualquier variable de entorno de la ejecución, salvo las
  dos del token, como valor de una variable, como token de un webhook de su
  elección o como dirección de uno.
- **La instancia de GitLab** a la que apunta la dirección. Recibe el token.

No se confía en los nombres, descripciones y demás textos que devuelve GitLab.

<a id="what-kitsuform-refuses"></a>
## Qué rechaza Kitsuform

| Área | Qué se rechaza |
| --- | --- |
| Política | Claves y valores desconocidos, un token de GitLab escrito en ella, un secreto escrito en claro, una clave privada, una URL con usuario o contraseña, una importación fuera de su directorio, un `value_from`, `url_from` o `token_from` que nombre el token. |
| Dirección | Redirecciones, una página siguiente en otro origen, una ruta que llegaría a otra dirección, una política que nombra otro host. |
| Salida | Los caracteres de control e invisibles se escriben como secuencias de escape. El token y los valores leídos del entorno se sustituyen por `[redacted]` en el texto libre. |
| Errores | No se cita lo que GitLab responde sobre variables, webhooks y claves de despliegue. |
| Respuestas | Una descripción que no es la de un rol no se lee como tal; una búsqueda de usuario que responde con otro usuario; una protección sin sus listas no se compara. |
| Escritura | Una entrada cuyo estado mostrado, o lo que la identifica, cambió desde que se mostró; cualquier cosa en un grupo o proyecto que se movió; un plan guardado que ya no coincide. |
| Ámbito | El valor de una variable de grupo nueva con ámbito de entorno no se envía hasta que GitLab muestra ese ámbito, salvo que declare ser Community Edition. |
| Pérdidas | Cambios destructivos sin su opción o confirmación; bajas cuando falló otro cambio de su familia. |

<a id="what-is-not-covered"></a>
## Qué no está cubierto

- Un secreto que alguien escribió en una descripción, un nombre o un título en
  GitLab o en la política se muestra y se guarda, salvo que además sea un valor que
  la ejecución lee del entorno.
- Un valor de menos de 4 caracteres no se sustituye en la salida. Kitsuform no lo
  pone ahí, pero otro texto puede contenerlo. Uno de menos de 8 caracteres es
  demasiado corto para ocultarlo con seguridad.
- Sustituir un valor que se puede adivinar puede confirmar la suposición.
- Lo que no muestra un plan no se comprueba antes de escribir. Un plan guardado no
  contiene ningún valor. Contiene los ids de los usuarios y grupos que nombran las
  ramas y etiquetas protegidas, reglas de aprobación y entornos, y las huellas de
  las claves de despliegue de las reglas de rama. Los nombres de los demás cambios
  se comparan tal como están escritos.
- Los grupos que una regla de aprobación conserva porque la política no escribe
  `groups` se vuelven a enviar sin comprobar que sigan llegando al proyecto.
- Una dirección de webhook que es en sí un secreto solo queda fuera de la política
  con [`url_from`](../reference/webhooks.md#addresses-that-are-secrets). Quien pueda
  leer los webhooks de un grupo o proyecto en GitLab ve la dirección.
- Un valor que cambia en el entorno entre `plan` y `apply` se escribe tal como está
  entonces.
- Un cambio hecho en GitLab entre la comprobación justo anterior a una escritura y
  la propia escritura se sobrescribe.
- El valor de una variable oculta y el token de un webhook no se pueden comprobar
  después.
- Una ejecución interrumpida entre la creación de una variable de grupo con ámbito y
  la escritura de su valor deja un valor provisional. El siguiente plan muestra un
  valor distinto, pero no en una variable oculta: quítala, o ejecuta con
  `--rotate-secrets`.
- La forma mostrada de una URL de webhook oculta lo que no parece una palabra
  normal. Un secreto formado por palabras en minúsculas se mostraría.
- Kitsuform no busca secretos en repositorios, pipelines ni logs de jobs.
- El plan guardado y el artefacto de un plan contienen nombres y ajustes de
  proyectos privados. Trátalos con la misma privacidad que los proyectos.

Consulta [ejecutar en GitLab CI/CD](../guides/run-in-ci.md) para saber qué token
puede recibir cada job.
