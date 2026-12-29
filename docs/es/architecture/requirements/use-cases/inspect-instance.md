---
title: UC-03 inspectInstance()
description: Especificación del caso de uso que muestra los datos de una instancia de GitLab y del token en uso.
---

<a id="use-case-information"></a>
## Información del caso de uso

| Atributo | Valor |
| --- | --- |
| Identificador | UC-03 |
| Nombre | `inspectInstance()` |
| Actor principal | Operador del grupo |
| Objetivo | Saber qué GitLab responde y qué es el token |
| Precondición | Hay un token en el entorno. No se necesita política. |
| Poscondición de éxito | Se muestran la versión, la edición y el plan, y la clase, los ámbitos y la caducidad del token |
| Poscondición de fallo | El motivo se informa sin el token |
| Comando | `kitsuform inspect instance` |

<a id="specification-diagram"></a>
## Diagrama de especificación

![Diagrama de estados UML que especifica la conversación de inspectInstance](../../../../_assets/diagrams/uc-inspect-instance.svg)

[Abrir el código PlantUML](../../../../_assets/diagrams/sources/uc-inspect-instance.puml)

<a id="detailed-conversation"></a>
## Conversación detallada

| Turno | Parte | Intercambio |
| --- | --- | --- |
| 1 | Operador del grupo | Nombra una instancia con `--host`, o toma la dirección del entorno |
| 2 | Kitsuform | Pide a GitLab los datos del token |
| 3 | Kitsuform | Pide la versión, la edición y el plan |
| 4 | Operador del grupo | Lee los datos y los avisos |

<a id="what-it-warns-about"></a>
## De qué avisa

| Aviso | Cuándo |
| --- | --- |
| `auth.expiring` | El token caduca en menos de 14 días |
| `instance.unsupported-version` | GitLab es anterior a 18.0.0 |

Ninguno de los dos cambia el código de salida. Las mismas comprobaciones abren cada
comando que contacta con GitLab, así que los avisos aparecen también allí.

<a id="internal-states"></a>
## Estados internos

| Estado | Descripción | Responsabilidad |
| --- | --- | --- |
| `NamingInstance` | Se elige la dirección | Aceptar HTTPS, o HTTP en la máquina local |
| `Authenticating` | Se comprueba el token | Rechazar uno ausente, inactivo o sin un ámbito que lea |
| `Measuring` | Se piden sus datos a la instancia | Decir `unknown` en lugar de adivinar |

<a id="connection-with-the-operator-context"></a>
## Conexión con el contexto del operador

- `NO_POLICY` → `inspectInstance()` → `INSTANCE_KNOWN`

| Salida | Significado |
| --- | --- |
| `0` | Se mostraron los datos |
| `2` | La dirección no es válida, o la instancia responde con una redirección |
| `3` | No hay token, o GitLab no lo acepta |
| `5` | GitLab falló o no respondió |

<a id="vocabulary"></a>
## Vocabulario

**Operador del grupo** nombra, lee.
**Kitsuform** pregunta, informa. No dice qué comandos funcionarán.

<a id="references"></a>
## Referencias

- [Detección de instancia, edición y plan](../../behavior/instance-detection.md)
- [Crear un token](../../../getting-started/token.md)
- Código: [`src/commands/inspect.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/inspect.ts), [`src/plan/session.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/session.ts), [`src/gitlab/instance.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/gitlab/instance.ts)
