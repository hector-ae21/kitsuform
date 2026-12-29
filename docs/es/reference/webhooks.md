---
title: Webhooks
description: Claves de webhooks, direcciones y tokens leídos del entorno y qué se muestra de una URL.
---

*Disponible desde 0.4.0.*

`webhooks` es una lista para proyectos, y para grupos en los niveles de pago de
GitLab. En Community Edition, y en una instancia que declara no tener licencia, los
webhooks de un grupo se bloquean (`unavailable.setting`). Una capa posterior
sustituye la lista entera.

```yaml
webhooks:
  - url: https://ci.example.com/hook
    events: [push, merge_requests]
    token_from: ACME_HOOK_TOKEN
```

<a id="keys"></a>
## Claves

| Clave | Valores | Significado |
| --- | --- | --- |
| `url` | texto | La dirección exacta, que identifica el webhook. Una entrada tiene exactamente una de `url` y `url_from`. |
| `url_from` | texto | Variable de entorno que contiene la dirección, cuando la propia dirección es un secreto. Una entrada tiene exactamente una de `url` y `url_from`. Disponible desde 1.1.0. |
| `events` | lista de `push`, `tag_push`, `merge_requests`, `issues`, `confidential_issues`, `notes`, `confidential_notes`, `pipelines`, `jobs`, `wiki_pages`, `deployments`, `feature_flags`, `releases`, `milestones`, `emoji`, `access_tokens` | Los eventos que lo envían. Un webhook nuevo usa `push` por defecto. |
| `branch_filter` | texto | Ramas cuyos eventos de push se envían. |
| `ssl_verification` | `true`, `false` | Verificar el certificado del receptor. |
| `token_from` | texto | Variable de entorno que contiene el token secreto. |
| `state` | `present`, `absent` | `absent` lo quita. Por defecto, `present`. |

<a id="behavior"></a>
## Comportamiento

Un webhook es el que tiene exactamente esa dirección; Kitsuform nunca cambia la
dirección de ninguno. Una entrada tiene exactamente una de `url` y `url_from`. Se
rechaza una URL con usuario o contraseña. `events` enumera todos los eventos que
lo envían; los demás se desactivan.

- **Lo que se muestra** de una URL es su origen y las partes de la ruta que son
  palabras normales en minúsculas (o `v1`, `v2`, etc.). Cualquier otra parte es
  `...`, la query es `?...` y el fragmento `#...`. Un secreto formado por palabras
  en minúsculas se mostraría: no uses uno así. Los webhooks que se ven iguales una
  vez mostrados se distinguen por su id en GitLab.
- Una dirección declarada dos veces con exactamente el mismo texto, con `url` o
  con `url_from`, o que GitLab tiene dos veces, es `conflict.duplicate`.
- El token sale de `token_from`. GitLab solo dice si hay uno, así que se escribe
  al crear el webhook, cuando no tiene ninguno o con `--rotate-secrets`.
  Sobrescribir uno es `destructive`, y el primero de un webhook existente es
  `sensitive`. Un GitLab anterior a 19.0 no lo dice, así que ahí no se detecta un
  token borrado a mano. Cuando GitLab no dice si hay uno, solo se escribe con
  `--rotate-secrets`, como `destructive`.
- `milestones` necesita GitLab 18.2 en un proyecto y 18.3 en un grupo. Antes, un
  webhook que lo pida es `unavailable.setting` y no se escribe nada de él.
- Una dirección que es en sí un secreto no se escribe en la política. Consulta
  [direcciones que son secretos](#addresses-that-are-secrets).
- Un webhook nuevo es `sensitive`, porque envía datos fuera. También lo es un cambio
  que añade eventos, cambia el filtro de ramas o lo deja enviándose por `http` o sin
  `ssl_verification`.
- GitLab limita la frecuencia con la que se crean webhooks. Kitsuform espera lo que
  pida GitLab, 60 segundos como máximo, y lo dice en la salida de error.

<a id="addresses-that-are-secrets"></a>
## Direcciones que son secretos

*Disponible desde 1.1.0.*

Algunos receptores, como los webhooks de chat, llevan la credencial en la
dirección. `url_from` nombra la variable de entorno que la contiene, allí donde se
ejecuta Kitsuform:

```yaml
webhooks:
  - url_from: ACME_CHAT_HOOK_URL
    events: [pipelines]
```

- Los informes, los planes guardados, los ids y los errores muestran el nombre de
  la variable en lugar de la dirección. Ni siquiera se muestra su origen. Un nombre
  que no esté escrito en mayúsculas, dígitos y `_` puede ser un secreto escrito por
  error: se muestra como `not shown`.
- El valor tiene que ser una dirección que `url` aceptaría. Cuando la variable
  falta, está vacía o contiene otra cosa, la entrada es `missing.value`, también con
  `state: absent`.
- **La dirección es lo único que identifica el webhook.** Cuando cambia el valor de
  la variable, el webhook con la dirección anterior deja de reconocerse: el plan
  crea uno nuevo y deja el antiguo en GitLab. Para quitar el antiguo, guarda su
  dirección en una segunda variable y decláralo con `state: absent`, o bórralo a
  mano.
- Con `--allow-missing-values`, una entrada cuya variable no existe queda fuera del
  plan. Cuenta como un valor no comparado, y un
  [aviso](codes.md#warnings) `webhooks.not-compared` nombra el webhook, su grupo o
  proyecto, su estado, sus eventos y `ssl_verification`, nunca su dirección.
- Un cambio de un webhook cuya dirección se envía por `http` sin cifrar lo dice en
  su nota.
- Un plan guardado tampoco contiene la dirección. `apply --plan` vuelve a
  planificar con el valor que la variable tiene entonces: se crea un webhook nuevo
  en esa dirección, y se rechaza un plan que cambiaba o quitaba un webhook que esa
  dirección ya no identifica.

Quien puede leer los webhooks de un grupo o proyecto en GitLab ve la dirección.
