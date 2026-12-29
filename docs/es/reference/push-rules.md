---
title: Reglas de push
description: Todas las claves de push_rules y cómo se comparan.
---

*Disponible desde 0.5.0.*

> [!WARNING]
> **GitLab Premium, sin probar en Premium**
>
> Estas funciones necesitan GitLab Premium. Se desarrollaron con la referencia de
> la API de GitLab 19.7 y se probaron en GitLab EE 19.7 sin licencia y contra un
> sustituto local de los endpoints Premium, no en Premium.

`push_rules` va en `defaults`, en un tipo o en una entrada de proyecto.

```yaml
push_rules:
  prevent_secrets: true
  commit_message: "^[A-Z]+-[0-9]+ "
  max_file_size: 50
```

Solo se comparan y escriben las claves declaradas, clave a clave entre las capas, y
`null` quita un valor que puso una capa anterior. Un texto vacío vacía una
expresión. Si un proyecto nunca tuvo reglas de push, se le crean.

Relajar es `sensitive`: desactivar una comprobación, vaciar o cambiar una expresión,
y un `max_file_size` mayor o `0`, que significa sin límite.

<a id="keys"></a>
## Claves

| Clave | Atributo de GitLab | Valores | Significado |
| --- | --- | --- | --- |
| `deny_delete_tag` | `deny_delete_tag` | `true`, `false` | No se pueden borrar etiquetas con un push. |
| `member_check` | `member_check` | `true`, `false` | Los autores de los commits deben ser usuarios de GitLab. |
| `prevent_secrets` | `prevent_secrets` | `true`, `false` | Rechazar ficheros que probablemente contengan secretos. |
| `commit_message` | `commit_message_regex` | texto | Expresión que deben cumplir los mensajes de commit. |
| `commit_message_not` | `commit_message_negative_regex` | texto | Expresión que no deben cumplir los mensajes de commit. |
| `branch_name` | `branch_name_regex` | texto | Expresión que deben cumplir los nombres de rama. |
| `author_email` | `author_email_regex` | texto | Expresión que deben cumplir los correos de los autores. |
| `file_name_not` | `file_name_regex` | texto | Expresión que no deben cumplir los nombres de fichero. |
| `max_file_size` | `max_file_size` | de 0 a 2147483647 | Tamaño máximo de fichero en MB; 0 es sin límite. |
| `committer_check` | `commit_committer_check` | `true`, `false` | Los committers usan un correo verificado. |
| `committer_name_check` | `commit_committer_name_check` | `true`, `false` | El nombre del autor coincide con la cuenta de GitLab. |
| `reject_unsigned_commits` | `reject_unsigned_commits` | `true`, `false` | Rechazar los commits sin firmar. |
| `reject_non_dco_commits` | `reject_non_dco_commits` | `true`, `false` | Rechazar los commits sin sign-off. |
