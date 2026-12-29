---
title: Riesgos y límites
description: Lo que aún puede salir mal con un uso cuidadoso de Kitsuform 1.x, qué lo reduce y qué no hace.
---

<a id="risks"></a>
## Riesgos

| ID | Riesgo | Qué lo reduce | Qué queda para el operador |
| --- | --- | --- | --- |
| RSK-01 | Una política pide algo erróneo y se aplica | Un plan completo, una confirmación y una segunda para los cambios destructivos | Revisar el plan y el cambio de la política |
| RSK-02 | Quien cambia la política envía un secreto a otro sitio | El token de Kitsuform no se puede nombrar, y un plan muestra los nombres de las variables | Proteger la rama que se aplica y dar al trabajo solo los secretos que necesita |
| RSK-03 | Alguien cambia GitLab entre la última comprobación y la escritura | Cada familia se lee de nuevo justo antes | El cambio se sobrescribe. Evitar editar a mano durante una aplicación. |
| RSK-04 | Una ejecución se detiene a mitad | Un orden que protege primero y ningún estado local que reparar | Ejecutar `plan` de nuevo y mirar lo que queda |
| RSK-05 | Otros leen un plan guardado o un artefacto | Modo de fichero `0600`, y acceso desde el rol Developer en el componente | Mantenerlo tan privado como los proyectos y eliminarlo tras usarlo |
| RSK-06 | GitLab cambia lo que devuelve un endpoint | Las respuestas desconocidas se bloquean o son un error, y una ejecución mensual contra Community Edition | Mantener la versión al día |
| RSK-07 | El token puede hacer más de lo necesario | `read_api` basta para leer, y `apply` lo rechaza antes de escribir | Usar dos tokens y el rol más bajo que funcione |
| RSK-08 | Un plan que no muestra diferencia confirma un valor adivinado | El valor nunca se muestra | No dejar que quien puede proponer una política elija además los valores de sus variables |

<a id="limits"></a>
## Límites

| ID | Límite | Efecto |
| --- | --- | --- |
| LIM-01 | No se deshace nada | Lo que se aplicó antes de un fallo se conserva. Consulta [ADR-011](../decisions/adr-011-no-rollback.md). |
| LIM-02 | Un valor oculto y el token de un webhook no se pueden leer | Se escriben cuando se crean o se rotan, y la desviación no se advierte |
| LIM-03 | Una ejecución que se interrumpe a la fuerza mientras crea una variable de grupo con ámbito deja un valor provisional | El siguiente plan lo muestra como un valor distinto, pero no cuando la variable está oculta: elimínala o usa `--rotate-secrets` |
| LIM-04 | Un valor de menos de 4 caracteres no se oculta | Se puede leer si otro texto lo contiene |
| LIM-05 | Un secreto escrito en una descripción, un nombre o un título forma parte de ese texto | Se muestra y se guarda, salvo que además sea un valor leído del entorno |
| LIM-06 | La forma que se muestra de la URL de un webhook escrita como `url` conserva las palabras corrientes | Se mostraría un secreto formado por palabras en minúsculas. Nombra una dirección así con `url_from` |
| LIM-07 | Un plan guardado solo lo aplica la versión que lo escribió | Tras una actualización, crea uno nuevo |
| LIM-08 | Un plan guardado no está firmado | No puede demostrar quién lo escribió. En su lugar, se compara con un plan nuevo. |
| LIM-09 | Las familias de GitLab Premium se desarrollaron contra la referencia de la API de GitLab 19.7, y se probaron en Enterprise Edition sin licencia y contra un sustituto local | No se probaron en GitLab Premium |
| LIM-10 | GitLab anterior a 19.6, y GitLab.com, no dan nombre al plan | Una licencia ausente solo se ve cuando GitLab rechaza |
| LIM-11 | Sin un rol suficiente, GitLab omite ajustes | Quedan bloqueados como no disponibles. `Maintainer` lee todos los ajustes de un proyecto, y los cambios de un grupo necesitan `Owner`. |
| LIM-12 | Un grupo compartido nuevo en la misma ejecución no se puede nombrar en una protección | La siguiente ejecución puede nombrarlo |
| LIM-13 | Como máximo 5 MB para un plan guardado, 1 MB para un fichero de política y 100 ficheros por carga | Los mayores se rechazan |

<a id="evidence"></a>
## Evidencia

- El [modelo de amenazas](../../security/threat-model.md) y la
  [compatibilidad](../../releases/compatibility.md)
- [Modelo de amenazas](../../security/threat-model.md), [Compatibilidad](../../releases/compatibility.md), [Cómo se aplican los cambios](../../reference/apply-behavior.md)
- [`premium-safety.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/premium-safety.test.ts): "a group the policy shares the project with is named by the next run"
