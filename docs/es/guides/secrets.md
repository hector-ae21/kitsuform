---
title: Secretos
description: Gestiona variables de CI/CD y direcciones y tokens de webhooks sin escribir ningún secreto en la política.
---

*Disponible desde 0.4.0.*

> [!CAUTION]
> **Seguridad: variables de grupo con ámbito creadas por 0.4.0 y 0.5.0**
>
> En GitLab Enterprise Edition sin licencia Premium, lo que incluye el plan
> Free, esas versiones creaban una variable de CI/CD de grupo que tenía un
> ámbito de entorno, y GitLab la guardaba para todos los entornos (`*`). La
> ejecución la daba por fallida y la variable se quedaba.
> [Revisa tus grupos](../releases/upgrading.md#check-the-scoped-variables-of-your-groups).

No se escribe ningún secreto en la política. El fichero nombra la variable de
entorno que lo contiene, allí donde se ejecuta Kitsuform. Kitsuform envía a GitLab
lo que encuentra en ella como valor de una variable o como dirección o token de un
webhook. GitLab envía el token a la dirección del webhook. Ningún comando imprime,
guarda ni incluye en un error el valor de una variable, el token de un webhook ni
una dirección leída del entorno.

```yaml title="kitsuform.yml"
version: 1
groups:
  my-company:
    defaults:
      variables:
        - key: DEPLOY_TOKEN
          environment: production
          value_from: ACME_DEPLOY_TOKEN
          masked: true
          protected: true
          raw: true
      webhooks:
        - url: https://ci.example.com/hook
          events: [push, merge_requests]
          token_from: ACME_HOOK_TOKEN
```

```console
ACME_DEPLOY_TOKEN=... ACME_HOOK_TOKEN=... kitsuform plan
```

<a id="cicd-variables"></a>
## Variables de CI/CD

Se declaran para un grupo, un subgrupo declarado y proyectos.

Un ámbito de entorno en una variable de grupo necesita GitLab Premium en Enterprise
Edition: sin él, GitLab entrega la variable a todos los entornos, así que crearla
es `unavailable.setting`. Lo mismo ocurre cuando no se puede leer la edición de
GitLab.

Desde GitLab 19.6 la instancia declara su plan, y `free`, que significa sin
licencia, bloquea la entrada. Cuando no nombra ningún plan, como antes de la 19.6
y en GitLab.com, la entrada se bloquea si GitLab rechaza los webhooks del grupo.
GitLab puede responder a ellos sin licencia, así que eso es solo un indicio. Salvo
que GitLab diga que es Community Edition, una variable de grupo nueva con
`environment` se crea por eso en dos pasos: primero con un valor provisional
aleatorio, y el valor real se envía solo cuando GitLab muestra el ámbito pedido.

- Con un ámbito más amplio, el valor provisional se borra y el cambio falla. El
  valor real nunca se envió.
- Si la creación no obtiene una respuesta legible, el valor tampoco se envía.
  Kitsuform busca la clave en el ámbito pedido y en `*`, borra lo que puede saber
  que es el valor provisional y nombra el resto para que lo quites tú.
- Si no se puede escribir el valor, el provisional se borra, de modo que la
  siguiente ejecución vuelve a crear la variable. Si tampoco se puede borrar,
  quítalo o ejecuta con `--rotate-secrets`.
- El valor provisional no se borra cuando el grupo tiene además la clave con otro
  ámbito, o cuando eso no se puede leer, para no borrar otra variable en su lugar.
  La ejecución lo nombra.

En un GitLab anterior a 18.0.0, o de una versión que no se puede leer, crear una
variable oculta es `unavailable.setting`: podría guardarse sin enmascarar.

<a id="an-address-that-is-a-secret"></a>
## Una dirección que es un secreto

*Disponible desde 1.1.0.*

Algunos receptores, como los webhooks de chat, llevan la credencial en la
dirección. Escribe `url_from` en lugar de `url`, con el nombre de la variable de
entorno que contiene la dirección:

```yaml title="kitsuform.yml"
version: 1
groups:
  my-company:
    defaults:
      webhooks:
        - url_from: ACME_CHAT_HOOK_URL
          events: [pipelines]
```

Define `ACME_CHAT_HOOK_URL` donde se ejecute Kitsuform, en GitLab CI/CD como
variable enmascarada y protegida, y ejecuta `kitsuform plan`. Los informes muestran
el nombre de la variable y nada de la dirección. Cuando cambies el valor, el plan
crea un webhook nuevo y deja el anterior en GitLab. Consulta
[direcciones que son secretos](../reference/webhooks.md#addresses-that-are-secrets).

<a id="plan-without-the-secrets"></a>
## Planificar sin los secretos

```console
kitsuform plan --allow-missing-values
```

Un valor cuya variable de entorno no existe no se compara ni bloquea su entrada.
Un webhook cuya variable de `url_from` no existe no se compara en absoluto: no forma
parte del plan, tanto si se fuera a crear como a cambiar o quitar, y un aviso
`webhooks.not-compared` lo dice por cada uno. La ejecución dice cuántos valores no
se compararon. Una entrada que solo difiere en lo que no se puede saber no es un
cambio. La que se crearía, o cuyos atributos difieren, se muestra con
`"value": "not compared"`, o `"token"` en un webhook. Una variable vacía no es una variable que falta. La opción no se
puede usar con `--out`, y `apply` no la admite.

<a id="rotate-what-cannot-be-compared"></a>
## Rotar lo que no se puede comparar

GitLab no devuelve el valor de una variable oculta ni el token de un webhook. Para
volver a escribirlos:

```console
kitsuform plan --rotate-secrets
kitsuform apply --rotate-secrets --allow-destructive
```

Los valores que se pueden leer se comparan igualmente y no necesitan la opción.
Cuando GitLab no responde a una escritura así, el cambio queda como `failed`,
porque nada puede decir si se hizo: ejecútalo otra vez.

<a id="what-is-hidden-in-output"></a>
## Qué se oculta en la salida

Los valores que nombran `value_from`, `url_from` y `token_from`, si tienen al menos
4 caracteres, se sustituyen por `[redacted]` en el texto libre, también en sus
formas codificadas para URL y escapadas para JSON. `plan`, `apply` y `audit` los
toman de todos los grupos y proyectos de la política, antes de preguntar nada a
GitLab, e `inspect config` del que muestra. De una dirección de `url_from` se quitan
también la forma normalizada, la ruta con la query (cuando tiene al menos 8
caracteres) y las formas con codificación porcentual en minúsculas. Un valor como
`main` queda por tanto oculto en todos esos textos. Los campos que lee un programa, como
`action`, `risk`, `code` y `status`, nunca se cambian. Un `id` o `key` que
contenga un valor también se oculta, y los identificadores que quedarían iguales
terminan en `~2`, `~3`, etc.

Un valor de menos de 8 caracteres es demasiado corto para ocultarlo con
seguridad, y la ejecución lo avisa. Ocultar un valor adivinable puede confirmar la
suposición.

Un plan en el que GitLab o la política contengan un valor así, por ejemplo en una
descripción, no se guarda. Un plan guardado no contiene ningún valor. Si la
variable de entorno cambia entre `plan` y `apply`, se escribe el valor nuevo, y
Kitsuform no puede notarlo. En los errores de las peticiones sobre variables, webhooks
y claves de despliegue no se cita lo que dice GitLab. Cuando la política no se carga,
solo se conoce y se oculta el token.

Las claves están en [variables de CI/CD](../reference/variables.md),
[webhooks](../reference/webhooks.md) y
[claves de despliegue](../reference/deploy-keys.md).
