---
title: Variables de CI/CD
description: Claves de variables, cómo se leen y comparan los valores, y variables enmascaradas y ocultas.
---

*Disponible desde 0.4.0.*

`variables` es una lista para un grupo, un subgrupo declarado y proyectos mediante
`defaults`, `types` y `projects`. Una capa posterior sustituye la lista entera. Una
entrada es la variable con esa `key` y ese ámbito `environment`. Lo que la lista no
nombra se deja como está, y una clave que no escribes en una entrada no se gestiona.

```yaml
variables:
  - key: DEPLOY_TOKEN
    environment: production
    value_from: ACME_DEPLOY_TOKEN
    masked: true
    protected: true
    raw: true
  - { key: LEGACY_KEY, state: absent }
```

<a id="keys"></a>
## Claves

| Clave | Valores | Significado |
| --- | --- | --- |
| `key` | texto | Nombre formado por letras, dígitos y `_`. |
| `environment` | texto, máximo 255 caracteres | Ámbito de entorno. Por defecto, `*`. |
| `value_from` | texto | Variable de entorno que contiene el valor donde se ejecuta Kitsuform. |
| `allow_empty` | `true`, `false` | Escribir un valor vacío cuando esa variable no existe o está vacía. |
| `masked` | `true`, `false` | Ocultar el valor en los logs de los jobs. |
| `hidden` | `true`, `false` | No volver a mostrar el valor. Solo al crearla. |
| `protected` | `true`, `false` | Solo para ramas y etiquetas protegidas. |
| `raw` | `true`, `false` | No expandir `$` en el valor. |
| `type` | `env_var`, `file` | Cómo la reciben los jobs. |
| `description` | texto, máximo 255 caracteres | Descripción. |
| `state` | `present`, `absent` | `absent` la quita. Por defecto, `present`. |

Un ámbito de entorno en una variable de grupo necesita GitLab Premium en Enterprise
Edition. Consulta
[cuándo se crea una variable así](../guides/secrets.md#cicd-variables).

<a id="values"></a>
## Valores

El valor se lee de la variable de entorno que nombra `value_from` y se compara con
lo que tiene GitLab. El plan dice `"value": "differs"`, y nada más sobre él. Una
variable nueva dice `"value": "set"`. Los espacios y los finales de línea se
conservan, también al final de un fichero. El plan muestra además `value_from`.

- Sin `value_from` solo se gestionan los atributos. En ese caso no se puede crear
  una variable nueva.
- Una variable de entorno inexistente o vacía bloquea la entrada (`missing.value`),
  salvo con `allow_empty: true`, que entonces escribe un valor vacío.
- `value_from` no puede nombrar `KITSUFORM_TOKEN` ni `GITLAB_TOKEN`, en ninguna
  combinación de mayúsculas y minúsculas.
- Un nombre que no está escrito con mayúsculas, dígitos y `_` puede ser un secreto
  escrito por error: se muestra como `not shown`.
- Sobrescribir un valor es `destructive`, y también una baja.
- Quitar `masked` o `protected` es `sensitive`. También lo es una variable nueva cuyo
  ámbito de entorno cubre uno que la clave ya tiene.
- GitLab no enmascara un valor con espacios o varias líneas, uno de menos de 8
  caracteres ni uno con `$` salvo que `raw` sea true. Una entrada así se bloquea
  (`conflict.masked`) antes de escribir nada. GitLab puede rechazar además otros
  caracteres, y entonces el cambio falla.

<a id="hidden-variables"></a>
## Variables ocultas

`hidden: true` crea una variable cuyo valor GitLab no devuelve nunca. También queda
enmascarada. GitLab solo lo decide al crearla. Para cambiarlo, quita la variable en
una ejecución y vuelve a declararla en otra. Pedirlo en una variable existente es
`conflict.hidden`. En un GitLab anterior a 18.0.0, o de una versión que no se puede
leer, crear una es `unavailable.setting`. Su valor no se puede comparar, así que se
escribe al crear la variable, o con `--rotate-secrets`.

Consulta [secretos](../guides/secrets.md).
