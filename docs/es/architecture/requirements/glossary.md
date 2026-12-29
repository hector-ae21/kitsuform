---
title: Glosario
description: Los términos de Kitsuform 1.x, cada uno definido una vez y usado con ese significado en todas las páginas.
---

| Término | Definición |
| --- | --- |
| Acción | Lo que hace un cambio: `create`, `update` o `delete`. |
| Adaptador | El módulo que lee, compara, escribe y verifica una familia. |
| Aditivo | El modo por defecto de `members` y `shared_with`: quien no aparece en la lista se deja como está. |
| Diferencia bloqueada | Una diferencia que no se aplicará, con un código y un motivo. |
| Límites de visibilidad | La visibilidad más amplia que un grupo permite dentro de él, y la más restringida que su contenido permite. |
| Cambio | Una diferencia de un recurso, con sus valores de antes y de después y su riesgo. |
| Confirmación | La respuesta a la pregunta de `apply`, o `--yes`. |
| Grupo declarado | Un grupo escrito bajo `groups` en la política. Incluye sus subgrupos. |
| Destructivo | El riesgo de un cambio que pierde algo que GitLab no conserva. Necesita una autorización propia. |
| Edición | Community (`CE`), Enterprise (`EE`) o `unknown`, según lo que GitLab dice de sí mismo. |
| Exacto | El modo de `members` y `shared_with` que además quita el acceso directo que no aparece en la lista. |
| Familia | Una clase de recurso, como `protected_branches`. |
| Hallazgo | Una regla de `audit` que un proyecto no cumple. |
| Instancia | Un GitLab, identificado por su dirección. |
| Capa | Un lugar de la política que da valores: `defaults`, un tipo, un proyecto, un grupo o un subgrupo. |
| Resultado | Cómo terminó un cambio: `applied`, `failed` o `blocked`. |
| Valor provisional | Un valor aleatorio guardado en lugar de un secreto hasta que GitLab muestra el ámbito correcto. |
| Plan | Los cambios, las diferencias bloqueadas y lo que no se pudo leer, para una selección. |
| Política | El fichero YAML y lo que importa. |
| Requisito previo | Un cambio que tiene que aplicarse antes que otro. |
| Riesgo | `normal`, `sensitive` o `destructive`. |
| Plan guardado | Un plan en un fichero JSON, vinculado a una política, una instancia, un usuario, una versión y un plazo. |
| Selector | `--group`, `--project` o `--type`, que reducen una ejecución. |
| Sensible | El riesgo de un cambio que abre el acceso o quita una salvaguarda. |
| Omitido | Un proyecto que se deja fuera porque está archivado, pendiente de eliminación o no gestionado. |
| Objetivo | El grupo o el proyecto con el que se compara una política. |
| Nivel | El plan que nombra GitLab, como `free` o `premium`. Ausente cuando no nombra ninguno. |
| Tipo | Un conjunto de ajustes con nombre, que la política asigna a un proyecto. |
| No leído | Un objetivo que no se pudo leer, de modo que no se comparó. |
