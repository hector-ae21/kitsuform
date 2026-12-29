---
title: Cómo se aplican los cambios
description: Confirmación, orden, verificación, reglas protegidas, fallos y planes guardados.
---

*Disponible desde 0.2.0.*

`apply` construye el mismo plan que `plan`, lo muestra y pregunta. La respuesta por
defecto es no. Sin un terminal donde preguntar, no se escribe nada salvo que pases
`--yes`. Cuando se te pregunta, el plan se escribe en la salida de error, donde está
la pregunta, y la pregunta nombra la instancia.

`--yes` no cubre los cambios destructivos. Un grupo que tiene uno solo se aplica con
`--allow-destructive`, o, cuando se te pregunta, después de que escribas su ruta. En
caso contrario, no se hace ninguno de los cambios de ese grupo.

<a id="order"></a>
## Orden

Para cada grupo declarado:

1. El grupo y después sus subgrupos, de arriba abajo: ajustes, variables, webhooks,
   miembros y grupos compartidos, y después una visibilidad más amplia, solo cuando
   todo lo anterior se aplicó.
2. Los proyectos.
3. La visibilidad que se restringe, de abajo arriba.

Un cambio que necesita que algo de esto ocurra antes queda `blocked.prerequisite`
cuando no ocurre. Los miembros y grupos compartidos siguen la misma regla que las
demás listas: primero altas y actualizaciones, y las bajas solo cuando todas ellas
se aplicaron. Consulta [grupos, miembros y compartidos](members-and-sharing.md).

Los proyectos se cambian uno tras otro. Justo antes de escribir cada familia de un
proyecto, Kitsuform la lee y la planifica de nuevo. Un cambio que ya no es el mismo,
o que ya no hace falta, no se escribe: queda `blocked` con `conflict.changed`, y los
demás continúan. Lo mismo ocurre con todos los cambios de un grupo o proyecto que ya
no tiene la ruta con la que se planificó. Un cambio que ya hizo otro anterior, como
un bloqueo que GitLab copia a los subgrupos, queda `applied`. Si no se puede leer la
familia, sus cambios quedan `blocked` con el motivo.

En cada proyecto:

1. Los ajustes, en una sola petición. Una visibilidad más amplia espera al final.
2. La rama por defecto, en su propia petición.
3. Las claves de despliegue que se añaden o reciben acceso de escritura.
4. Las ramas protegidas.
5. Las etiquetas protegidas.
6. Las labels.
7. Las variables de CI/CD.
8. Los webhooks.
9. Los miembros.
10. Los grupos compartidos.
11. Las reglas de push (0.5.0 para este y los tres siguientes).
12. Los ajustes de aprobación.
13. Las reglas de aprobación.
14. Los entornos protegidos.
15. El acceso de escritura que se retira a las claves de despliegue, y las claves que
   se quitan.
16. Una visibilidad más amplia, solo cuando todo lo demás del proyecto se aplicó. En
   caso contrario se informa como `blocked.prerequisite`.

Una regla de aprobación que nombra una rama que protege la misma ejecución espera a
esa rama.

Entre las ramas protegidas, y entre las etiquetas protegidas, las reglas se crean y
actualizan primero. Una regla solo se quita cuando todos los demás cambios de esa
familia en el proyecto se aplicaron y se releyeron; en caso contrario, la baja queda
`blocked.prerequisite`.

Cuando GitLab rechaza la petición de los ajustes, todos los ajustes que contiene
fallan con el mismo mensaje.

<a id="verification"></a>
## Verificación

Después de escribir, Kitsuform vuelve a leer el recurso y compara cada valor. GitLab
responde con éxito a algunas cosas que no hace, como activar Service Desk en una
instancia sin correo entrante. Un valor que GitLab no tiene se informa como `failed`
con `verify.mismatch`.

Una escritura solo se reenvía cuando GitLab responde 429, que significa que no la
ejecutó, hasta cuatro intentos en total. Cada uno espera el tiempo que pide GitLab,
pero nunca más de 60 segundos. Tras un error de red o del servidor nadie sabe si la
escritura se hizo, así que Kitsuform lee: si GitLab tiene el valor deseado, el
cambio queda `applied`, y si no, `failed`.

<a id="protected-branches"></a>
## Ramas protegidas

Una regla se cambia sobre sí misma mediante GraphQL, enviando a la vez quién puede
hacer push, quién puede hacer merge y el force push. Nunca se quita y se vuelve a
crear, así que la rama no queda nunca sin protección. Las claves de despliegue que
la regla ya tiene se conservan. Si GraphQL no está disponible, el cambio se bloquea.

El único `POST` que no es una escritura es la consulta GraphQL que busca el id de
cada regla. Solo `apply` la envía.

Una regla nueva con un nivel por lado se crea con ese nivel. Los usuarios, los
grupos y varios niveles se envían como una lista de entradas.

<a id="protected-tags"></a>
## Etiquetas protegidas

GitLab no puede editar una regla de etiqueta protegida. Para cambiar la regla `v*`,
Kitsuform:

1. crea la regla temporal `v**`, que coincide con las mismas etiquetas y no deja a
   nadie crearlas;
2. borra `v*`;
3. crea `v*` con el nivel nuevo;
4. borra `v**`.

Una etiqueta se puede crear cuando alguna regla que coincide con ella lo permite,
así que en ningún paso puede alguien crear una etiqueta que no permitan ni la regla
antigua ni la nueva. Cada paso se relee antes del siguiente. Cuando GitLab no deja la
regla nueva como se pidió, el mensaje dice qué tiene bajo ese nombre, o que las
etiquetas están bloqueadas por la regla temporal.

El nombre temporal tiene siempre dos o más asteriscos seguidos. El último `*` del
nombre pasa a ser `**`, y un nombre sin comodín, como `v1`, recibe `**` al final
(`v1**`), que mientras exista también cubre otras etiquetas que empiecen por `v1`.
Cuando el nombre temporal está ocupado, se añade otro `*`.

Si se detiene a medias, ninguna etiqueta queda nunca abierta a más de lo que
permiten la regla antigua o la nueva, y el siguiente `plan` y `apply` terminan el
trabajo. Cuando GitLab no dice si quitó la regla antigua, la temporal se deja. Una
regla con esa forma para un nombre de tu política, que no deja crear a nadie y que
tu política no declara, se toma por una regla temporal de Kitsuform, la haya creado
quien la haya creado: `plan` muestra su eliminación como `sensitive`. Para conservar
una regla así, declárala. Una regla con cualquier otra forma, como `v1*` junto a
`v1`, no se toca nunca.

Una regla temporal solo se quita cuando la regla a la que sustituye existe con el
nivel que pediste; si no, se informa como `blocked.prerequisite` y se queda. No se
toca mientras esa regla no se pueda sustituir (`conflict.access-levels`), ni cuando
tu política ya no dice que la regla deba existir.

<a id="when-something-fails"></a>
## Cuando algo falla

Un fallo no detiene la ejecución. Todos los cambios planificados terminan como
`applied`, `failed` o `blocked`. No se deshace nada: ejecuta `plan` de nuevo para ver
qué queda, y `apply` para continuar.

<a id="saved-plans"></a>
## Planes guardados

```bash
kitsuform plan --out plan.json --expires-in 30
kitsuform apply --plan plan.json
```

El fichero contiene la versión de Kitsuform, la dirección, el usuario del token, un
resumen de la política, los selectores, cada cambio con sus valores de antes y
después, y cada diferencia bloqueada. Un cambio de una rama o etiqueta protegida,
una regla de aprobación o un entorno protegido conserva además los ids de los
usuarios y grupos que nombra y las huellas de sus claves de despliegue, para que se
detecte un nombre que se ha asignado a otro. Nunca contiene el token ni un
[secreto](../guides/secrets.md): un plan cuyos textos contienen uno no se guarda.
Los valores y los mensajes vienen de la política y de GitLab, y Kitsuform no puede
saber si alguien escribió en ellos otro secreto, por ejemplo en una descripción. En
Linux y macOS solo su propietario puede leer el fichero; Windows lo ignora, así que
guárdalo en una carpeta que solo tú puedas leer. Sigue
[`schema/plan.schema.json`](https://github.com/hector-ae21/kitsuform/blob/v1.3.1/schema/plan.schema.json). Es válido durante 60 minutos salvo que
`--expires-in` diga otra cosa. Un plan que no pudo leer todos los proyectos no se
guarda.

`apply --plan` comprueba todo lo anterior, vuelve a leer GitLab y planifica de
nuevo. Si un cambio o una diferencia bloqueada difiere, no se aplica nada y el
código de salida es 2. Sigue preguntando antes de escribir. Un cambio guardado sin
esos ids solo se acepta cuando no nombra ningún usuario ni grupo.
