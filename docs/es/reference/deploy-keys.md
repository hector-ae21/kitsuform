---
title: Claves de despliegue
description: Claves de deploy_keys, huellas, títulos compartidos y cómo sustituir una clave.
---

*Disponible desde 0.4.0.*

`deploy_keys` es una lista para proyectos. Una capa posterior sustituye la lista
entera.

```yaml
deploy_keys:
  - { title: ci, key: "ssh-ed25519 AAAA... ci@example.com", can_push: false }
  - { key: "ssh-ed25519 BBBB...", state: absent }
```

<a id="keys"></a>
## Claves

| Clave | Valores | Significado |
| --- | --- | --- |
| `key` | texto | La clave pública. |
| `title` | texto, máximo 255 caracteres | Título, necesario para añadirla. |
| `can_push` | `true`, `false` | Acceso de escritura al repositorio. Una clave nueva usa `false`. |
| `state` | `present`, `absent` | `absent` la quita. Por defecto, `present`. |

<a id="behavior"></a>
## Comportamiento

Una entrada es la clave con esa huella SHA-256. La clave pública no es un secreto. Se
rechaza una clave privada, sin repetirla.

- GitLab comparte el título de una clave entre todos los proyectos que la tienen, así
  que solo se escribe al añadirla. Otro título es `conflict.shared-title`. Al añadir
  una clave que GitLab ya tiene se conserva su título antiguo, y el cambio falla
  diciendo cuál.
- GitLab rechaza una clave que ya tiene con otro comentario: escríbela como se añadió
  la primera vez.
- `can_push: true` es `sensitive` cuando se concede por primera vez. Una baja es
  `destructive`.
- `protected_branches` puede nombrar una clave que añade la misma ejecución. Las claves
  se añaden antes que las reglas, y el permiso de escritura se retira y las claves
  se eliminan después de ellas. No se
  quita una clave que una regla de la política todavía nombra.
- Para sustituir una clave, declara la nueva con el mismo título y la antigua con
  `state: absent`.
