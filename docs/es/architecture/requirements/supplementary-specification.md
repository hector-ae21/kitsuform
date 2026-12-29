---
title: Especificación complementaria
description: Las reglas y requisitos de calidad que se cumplen en todos los casos de uso de Kitsuform 1.x, cada uno con un identificador y su evidencia.
---

Las [especificaciones de casos de uso](use-cases/index.md) dicen qué ocurre en cada
conversación. Esta página reúne lo que tiene que cumplirse en todas.

<a id="how-to-read-it"></a>
## Cómo leerla

- Cada enunciado se puede comprobar: una prueba, un fichero o un workflow puede
  demostrar que es falso.
- La evidencia cita el título de una prueba y enlaza su fichero.
- "Sin prueba" marca lo que ninguna prueba demuestra. Significa que la evidencia es leer
  el código, no que el comportamiento sea erróneo.

La [matriz de trazabilidad](../verification/traceability-matrix.md) relaciona los
mismos identificadores con los ficheros del código y los casos de uso.

<a id="business-rules"></a>
## Reglas de negocio

| ID | Requisito | Evidencia |
| --- | --- | --- |
| BR-01 | Lo que la política no declara ni se compara ni se cambia. | [`shape.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/shape.test.ts): "every key is compared when equal, different and absent" |
| BR-02 | Una capa posterior gana a una anterior, una lista sustituye a una lista y `null` quita un valor. | [`edges.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/edges.test.ts): "a later layer replaces a list, and null removes it" |
| BR-03 | Una clave, un valor, un tipo, un proyecto o un subgrupo desconocidos son un error. | [`config.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/config.test.ts): "an unknown key names its line and the closest key"; [`cli.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/cli.test.ts): "a declared project the group does not have is an error"; [`groups.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/groups.test.ts): "a declared subgroup that does not exist stops its group" |
| BR-04 | El acceso que no aparece en la lista se quita solo en el modo `exact`. | [`groups.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/groups.test.ts): "a project takes members and shares from its layers"; [`groups.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/groups.test.ts): "exact members never remove the token, bots or the last owner" |
| BR-05 | Los problemas de una política se informan juntos, cada uno con su ubicación y sin repetir un valor erróneo. | [`config.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/config.test.ts): "wrong values and types say what is accepted without repeating them" |
| BR-06 | El tipo de un proyecto viene solo de la política. | [`src/config/resolve.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/resolve.ts). Sin prueba: ninguna trata solo de esto. |
| BR-07 | Lo que se omite se nombra, y lo que se excluye se cuenta. | [`cli.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/cli.test.ts): "plan lists changes, blocked, skipped and excluded" |
| BR-08 | Una auditoría nunca toma un atributo ausente como superado. | [`cli.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/cli.test.ts): "audit without rules says so, and a missing attribute is not a pass" |
| BR-09 | No se crea, elimina, mueve ni renombra ningún grupo o proyecto. | [`src/resources/registry.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/registry.ts): ninguna familia lo hace. Sin prueba. |
| BR-10 | La política que escribe `init` pide lo que GitLab tiene. | [`init.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/init.test.ts): "init writes a policy that asks for what GitLab holds" |

<a id="safety"></a>
## Seguridad de las operaciones

| ID | Requisito | Evidencia |
| --- | --- | --- |
| SAF-01 | Solo `apply` escribe. Los demás comandos envían únicamente peticiones `GET`. | [`cli.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/cli.test.ts): "every read command sends only GET"; [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts): "plan and audit send only GET, even with branch rules to change" |
| SAF-02 | No se escribe nada sin una confirmación. | [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts): "without a yes nothing is written" |
| SAF-03 | Un cambio destructivo necesita una autorización propia. | [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts): "a destructive change needs more than --yes" |
| SAF-04 | Un cambio que ya no es el que se mostró no se escribe. | [`safety.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safety.test.ts): "what changed while the question was open is not written"; [`safeguards.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safeguards.test.ts): "a project moved between the plan and the write is not written" |
| SAF-05 | Un plan guardado se aplica tal como se revisó, o no se aplica. | [`saved-plan.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/saved-plan.test.ts): "a saved plan is refused as a whole when anything differs"; [`safeguards.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safeguards.test.ts): "a saved plan is refused when a name now belongs to another id" |
| SAF-06 | Una baja espera a los demás cambios de su familia. | [`safety.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safety.test.ts): "a removal waits until everything else of its family was applied" |
| SAF-07 | Una visibilidad más amplia espera al resto de su objetivo. | [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts): "a wider visibility waits for everything else in the project"; [`safeguards.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safeguards.test.ts): "a group widens only when everything else of it was applied" |
| SAF-08 | El usuario del token, los bots y el último propietario no se quitan. | [`groups.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/groups.test.ts): "exact members never remove the token, bots or the last owner"; [`safeguards.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safeguards.test.ts): "only active people count as owners, and not for less time" |
| SAF-09 | Cambiar una regla de rama nunca deja la rama sin protección, y sustituir una regla de etiqueta nunca deja abiertas las etiquetas. | [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts): "branch rules change in place, keeping deploy keys and force push"; [`bridge.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/bridge.test.ts): "stopping after any request of the bridge leaves it guarded and recoverable" |
| SAF-10 | Lo que no se puede aplicar o leer se informa, no se omite. | [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts): "a branch rule that cannot be rewritten safely is left alone"; [`premium-safety.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/premium-safety.test.ts): "what GitLab leaves out of a protection is unreadable" |
| SAF-11 | Un plan guardado caduca, y solo se guarda uno completo. | [`saved-plan.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/saved-plan.test.ts): "a saved plan expires, and only a complete one is saved" |

<a id="security"></a>
## Seguridad

| ID | Requisito | Evidencia |
| --- | --- | --- |
| SEC-01 | La política no puede elegir adónde se envía el token. | [`cli.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/cli.test.ts): "the address comes from --host, then the variables, never the file" |
| SEC-02 | Una política que contiene un token de GitLab se rechaza, y el token no se repite. | [`config.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/config.test.ts): "anything shaped like a token is refused and not repeated" |
| SEC-03 | El token no sigue ninguna redirección ni ninguna página de otro origen. | [`client.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/client.test.ts): "does not send the token to a next page elsewhere" |
| SEC-04 | El token y los valores de los secretos se eliminan de todas las salidas. | [`secrets.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/secrets.test.ts): "no command shows a secret when GitLab accepts everything"; [`library-and-failures.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/library-and-failures.test.ts): "what the library returns holds neither the token nor a value of the policy"; [`webhook-url-from.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/webhook-url-from.test.ts): "no command, format or file shows any part of an address from url_from" |
| SEC-05 | Un secreto no se puede escribir en claro donde la política espera uno. | [`families.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/families.test.ts): "the file refuses what would put a secret in it, without repeating it" |
| SEC-06 | El texto que viene de GitLab no puede controlar el terminal. | [`cli.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/cli.test.ts): "hostile names are escaped in text and the token is redacted"; [`safety.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safety.test.ts): "JSON output holds no raw control or bidirectional character" |
| SEC-07 | Salvo que GitLab diga que es Community Edition, el valor de una variable de grupo con ámbito nueva se envía solo después de que GitLab muestre su ámbito. | [`scoped-variable.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/scoped-variable.test.ts): "the value goes to a scoped group variable only once GitLab shows the scope" |
| SEC-08 | Lo que GitLab responde sobre un secreto no se cita. | [`families.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/families.test.ts): "what GitLab says about a secret is never quoted" |
| SEC-09 | Solo se usa HTTPS, excepto en la máquina local. | [`client.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/client.test.ts): "only https, or http on the loopback, without credentials" |
| SEC-10 | El componente de CI/CD instala el paquete sin las variables del trabajo. | [`template.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/template.test.ts): "the job installs without the variables of the job and prints no plan" |

<a id="usability"></a>
## Usabilidad

| ID | Requisito | Evidencia |
| --- | --- | --- |
| USA-01 | Una opción que un comando no usa se rechaza, no se ignora. | [`cli.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/cli.test.ts): "usage errors are exit 2, also as JSON" |
| USA-02 | Con `--format json`, la salida estándar es un documento que sigue un esquema publicado. | [`minimum-version.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/minimum-version.test.ts): "warnings are in the JSON document, which always has the list"; [`contract.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/contract.test.ts): "a removed or widened output field fails, and a new field or code passes" |
| USA-03 | El código de salida es la peor situación de la ejecución, en un orden fijo. | [`cli.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/cli.test.ts): "exit precedence across groups and projects" |
| USA-04 | La pregunta nombra la instancia y se hace junto al plan. | [`safety.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safety.test.ts): "the plan is shown where the question is asked, with the instance" |
| USA-05 | Cuando nada difiere, no se pregunta nada. | [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts): "nothing to change asks nothing, and text reports each outcome" |

<a id="reliability"></a>
## Fiabilidad

| ID | Requisito | Evidencia |
| --- | --- | --- |
| REL-01 | Cada escritura se relee, y un éxito que GitLab no llevó a cabo es un fallo. | [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts): "a success GitLab did not carry out is a failure, for every kind of write" |
| REL-02 | Una escritura sin una respuesta clara no se envía otra vez. | [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts): "an unknown answer is settled by reading again, and never sent twice"; [`groups.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/groups.test.ts): "a write is repeated after 429 only" |
| REL-03 | Una lectura se intenta hasta cuatro veces y espera lo que pide GitLab, hasta un minuto. | [`client.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/client.test.ts): "retries 429 and 5xx, honoring Retry-After up to a minute"; [`client.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/client.test.ts): "gives up after four attempts and does not retry other errors" |
| REL-04 | Las peticiones simultáneas nunca superan `--concurrency`. | [`client.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/client.test.ts): "keeps to the concurrency limit and to a path prefix" |
| REL-05 | Un fallo en un grupo, proyecto o familia no detiene a los demás. | [`premium.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/premium.test.ts): "a write GitLab refuses fails that family only"; [`cli.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/cli.test.ts): "exit precedence across groups and projects" |
| REL-06 | Una lista incompleta es un error. | [`client.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/client.test.ts): "reads once more when the total differs, then fails" |

<a id="supportability"></a>
## Mantenibilidad

| ID | Requisito | Evidencia |
| --- | --- | --- |
| SUP-01 | Lo que publicó `1.0` se compara con ficheros registrados. | [`contract.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/contract.test.ts): "commands, options, defaults and variables are those of 1.0"; "what the package root exports is kept" |
| SUP-02 | Solo un módulo contacta con GitLab. | [`source-policy.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/source-policy.test.ts): "reserved names, comments and private references are refused" |
| SUP-03 | Las claves de la política se escriben en un solo lugar. | [`shape.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/shape.test.ts): "the published schema accepts a policy with every key and refuses a typo" |
| SUP-04 | Cada código está registrado y documentado. | [`contract.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/contract.test.ts): "the registry lists exactly the codes of the source"; [`minimum-version.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/minimum-version.test.ts): "every code is listed in the documentation of the commands" |
| SUP-05 | Las pruebas cubren al menos el 99 % de las líneas y funciones y el 95 % de las ramas. | [`scripts/coverage-floor.json`](https://github.com/hector-ae21/kitsuform/blob/v1.x/scripts/coverage-floor.json), que se comprueba en cada pull request |

<a id="compatibility"></a>
## Compatibilidad

| ID | Requisito | Evidencia |
| --- | --- | --- |
| COM-01 | GitLab 18.0.0 o posterior. Sobre una anterior se avisa. | [`minimum-version.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/minimum-version.test.ts): "an instance older than the oldest supported version is warned about, not stopped" |
| COM-02 | Node.js 24 o posterior para el paquete de npm. Su comando rechaza uno anterior. | [`bin/kitsuform.js`](https://github.com/hector-ae21/kitsuform/blob/v1.x/bin/kitsuform.js). Sin prueba: ninguna ejecuta una versión anterior. |
| COM-03 | Lo que la edición o la licencia no ofrece se bloquea, y el resto continúa. | [`premium.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/premium.test.ts): "families that GitLab does not offer are blocked and the rest goes on"; [`unlicensed.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/unlicensed.test.ts): "without a license, what is free is planned as with one" |
| COM-04 | Lo que una versión antigua aceptaría e ignoraría se bloquea. | [`minimum-version.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/minimum-version.test.ts): "a webhook event that the instance does not have is blocked, not written"; [`scoped-variable.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/scoped-variable.test.ts): "where the version or edition is unknown, what old versions ignore is blocked" |
