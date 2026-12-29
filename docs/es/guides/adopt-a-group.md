---
title: Adoptar un grupo existente
description: Escribe con init una política a partir de lo que un grupo tiene ahora y edítala paso a paso.
---

*Disponible desde 0.3.0.*

```console
kitsuform init --group my-company --out kitsuform.yml
kitsuform plan
```

`init` escribe una política que pide lo que GitLab tiene ahora, así que el plan
está vacío.

<a id="how-the-file-is-built"></a>
## Cómo se construye el fichero

- Un valor que comparten al menos dos proyectos, y que tienen más de la mitad de
  ellos, va a `defaults`.
- El resto va a cada proyecto, con `null` cuando un proyecto no tiene valor para
  un valor por defecto.
- Se escriben los ajustes del grupo y de sus subgrupos.
- Las ramas protegidas, las etiquetas protegidas y las labels se escriben cuando
  el fichero puede expresarlas.
- Desde 0.5.0, las reglas de push, las aprobaciones y los entornos protegidos se
  escriben a partir de un proyecto que los tenga, salvo en Community Edition.

<a id="what-is-never-written"></a>
## Lo que nunca se escribe

- Los miembros y los grupos con los que se comparte.
- Las variables de CI/CD, los webhooks y las claves de despliegue, y cualquier
  otra cosa que pueda contener un secreto.
- Los textos y nombres que parecen un secreto: un token o una cookie de sesión de
  GitLab, el token en uso, una URL con parte de usuario y una URL con una
  credencial en la query.

Un proyecto con una ruta así implica que no se escriben `defaults`, para que no
quede gestionado. Los proyectos archivados y los marcados para borrar no se
incluyen.

Un nombre que parece un secreto no se repite en ningún sitio. Los caracteres que no
se pueden ver se escriben como `\uXXXX`.

Lo que se dejó fuera se enumera al principio del fichero y en la salida de error.

Sin `--out`, la política va a la salida estándar. Con ella, nunca se sobrescribe
un fichero existente.

<a id="edit-in-small-steps"></a>
## Edita en pasos pequeños

1. Haz commit del fichero tal como se escribió.
2. Cambia una regla.
3. Ejecuta `kitsuform plan` y comprueba que solo aparece esa regla.
4. Aplica y continúa.

Para ver qué línea del fichero decide un valor:

```console
kitsuform inspect config --project my-company/platform/api
```
