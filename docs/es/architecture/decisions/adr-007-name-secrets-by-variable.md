---
title: "ADR-007: Nombrar los secretos por su variable de entorno"
description: Por qué una política contiene el nombre de la variable que tiene un secreto, y nunca el secreto.
nav: "ADR-007: Name secrets by their environment variable"
---

| Atributo | Valor |
| --- | --- |
| Estado | En vigor en `1.0.0` |
| Primera versión que lo muestra | `0.4.0`, publicada el 2026-12-25 ([changelog](https://github.com/hector-ae21/kitsuform/blob/v1.x/CHANGELOG.md)) |
| Motivo | Se declara en el changelog y en la documentación de secretos |

<a id="context"></a>
## Contexto

Las variables de CI/CD y los webhooks necesitan valores que no deben estar en un
repositorio. Sin el valor, un plan no puede saber si GitLab tiene el correcto.

<a id="decision"></a>
## Decisión

La política da el nombre de una variable de entorno, en `value_from` o
`token_from`, y desde 1.1.0 en `url_from` para la dirección de un webhook. El valor
se lee en memoria y nunca se muestra; el valor de una variable se compara por su
resumen criptográfico. Las variables del propio token de Kitsuform no se pueden
nombrar. Es posible un plan sin los valores, y dice cuántos no comparó.

<a id="consequences"></a>
## Consecuencias

- La política la puede leer cualquiera que pueda leer los ajustes.
- Los secretos los guarda el sistema de CI/CD, que ya los protege.
- Quien escribe la política que se aplica decide adónde va cada valor, así que la
  rama tiene que estar protegida.
- El plan de una merge request se puede ejecutar sin ningún secreto, con menos que
  comparar.
- Una dirección de `url_from` es lo único que identifica su webhook, así que un
  valor nuevo crea un webhook nuevo y deja el anterior.

<a id="evidence"></a>
## Evidencia

- [`src/config/secrets.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/secrets.ts), [Secretos](../../guides/secrets.md), [Modelo de amenazas](../../security/threat-model.md)
- [`families.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/families.test.ts): "the file refuses what would put a secret in it, without repeating it"
- [`findings.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/findings.test.ts): "a plan without the secrets compares what it can and says how much it could not"
