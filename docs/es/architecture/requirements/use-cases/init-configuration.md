---
title: UC-04 initConfiguration()
description: Especificación del caso de uso que escribe una primera política a partir de lo que un grupo de GitLab tiene ahora.
---

<a id="use-case-information"></a>
## Información del caso de uso

| Atributo | Valor |
| --- | --- |
| Identificador | UC-04 |
| Nombre | `initConfiguration()` |
| Actor principal | Autor de la política |
| Objetivo | Partir de una política que ya describe un grupo |
| Precondición | Un token que pueda leer el grupo |
| Poscondición de éxito | Se escribe una política que se carga, en un fichero nuevo o en la salida estándar, con la lista de lo que se dejó fuera |
| Poscondición de fallo | No se escribe ningún fichero |
| Comando | `kitsuform init --group my-company` |

<a id="specification-diagram"></a>
## Diagrama de especificación

![Diagrama de estados UML que especifica la conversación de initConfiguration](../../../../_assets/diagrams/uc-init-configuration.svg)

[Abrir el código PlantUML](../../../../_assets/diagrams/sources/uc-init-configuration.puml)

<a id="detailed-conversation"></a>
## Conversación detallada

| Turno | Parte | Intercambio |
| --- | --- | --- |
| 1 | Autor de la política | Nombra un grupo, y un fichero con `--out` si quiere uno |
| 2 | Kitsuform | Lee el grupo, sus subgrupos y sus proyectos |
| 3 | Kitsuform | Pone en `defaults` lo que comparten la mayoría de los proyectos, y el resto en cada proyecto |
| 4 | Kitsuform | Carga el texto que escribió, como lo haría cualquier otro comando |
| 5 | Autor de la política | Lee la política y lo que se dejó fuera |

<a id="what-goes-into-the-defaults"></a>
## Qué va a los valores por defecto

Un valor va a `defaults` cuando al menos dos proyectos lo tienen y son más de la
mitad. Un proyecto que difiere lo dice en su propia entrada.

<a id="what-is-left-out"></a>
## Qué se deja fuera

- Los miembros, grupos compartidos, variables de CI/CD, webhooks y claves de
  despliegue, siempre. Nombran a personas o pueden necesitar un secreto. Una rama
  protegida sigue nombrando sus claves de despliegue por su título.
- Un texto que parece un secreto, esté donde esté.
- Lo que GitLab no dejó leer al token.
- Las reglas de push, las aprobaciones y los entornos protegidos, en Community
  Edition o cuando la instancia dice que no tiene licencia.

Lo que se leyó y no se pudo escribir se enumera, una línea por cada cosa.

<a id="internal-states"></a>
## Estados internos

| Estado | Descripción | Responsabilidad |
| --- | --- | --- |
| `NamingGroup` | Se nombra un grupo | Negarse a empezar sin uno |
| `Reading` | Se lee GitLab | Enviar solo peticiones `GET` |
| `Composing` | Se escribe la política | Dejar fuera lo que pueda ser un secreto |
| `Proving` | Se carga la política | No entregar nunca un fichero que no se carga |

<a id="connection-with-the-operator-context"></a>
## Conexión con el contexto del operador

- `NO_POLICY` → `initConfiguration()` → `POLICY_VALIDATED`

| Salida | Significado |
| --- | --- |
| `0` | La política se escribió |
| `2` | El fichero existe (`init.exists`) o no se puede escribir (`init.unwritable`), o una opción es errónea |
| `3` | No hay token, o GitLab lo rechazó a él o al grupo |
| `4` | No se pudo leer algo que se necesita |
| `5` | GitLab falló |

Un fichero existente nunca se sustituye, y no se sigue un enlace.

<a id="vocabulary"></a>
## Vocabulario

**Autor de la política** nombra, revisa, conserva.
**Kitsuform** lee, compone, demuestra. No juzga si lo que existe es bueno.

<a id="references"></a>
## Referencias

- [Adoptar un grupo existente](../../../guides/adopt-a-group.md)
- [Realización de `init`](../../software/use-case-realizations.md#initconfiguration)
- Código: [`src/commands/init.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/init.ts), [`src/plan/snapshot.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/snapshot.ts)
