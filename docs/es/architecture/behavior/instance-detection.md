---
title: Detección de instancia, edición y plan
description: Qué averigua Kitsuform de una instancia de GitLab y qué bloquea por su versión, su edición o su licencia.
nav: Detección de la instancia
---

![Diagrama de actividad que lee los metadatos de GitLab, deduce versión, edición y plan, y decide si las familias de pago se bloquean sin intentarlas](../../../_assets/diagrams/instance-detection.svg)

[Abrir el código PlantUML](../../../_assets/diagrams/sources/instance-detection.puml)

<a id="three-facts"></a>
## Tres datos

| Dato | Origen | Cuando GitLab no lo dice |
| --- | --- | --- |
| Versión | `version` de `/metadata` | `unknown`, se trata como una antigua |
| Edición | `enterprise`, o una versión que termina en `-ee` | `unknown`, se trata como una que puede ignorar lo que no ofrece |
| Plan | `plan` de la misma respuesta | Ausente. No se concluye nada de ello. |

GitLab da nombre a su plan desde la versión 19.6. GitLab.com no lo da.

<a id="what-needs-a-paid-tier"></a>
## Lo que necesita un nivel de pago

Estas cosas necesitan GitLab Premium: reglas de push, ajustes de aprobación, reglas
de aprobación, entornos protegidos, y usuarios, grupos o varios roles en una rama o
etiqueta de Git protegida. También los webhooks de un grupo.

| Lo que se sabe | Lo que hace Kitsuform |
| --- | --- |
| Community Edition | Lo bloquea, por sí mismo o porque GitLab lo rechaza |
| El plan es `free` | Lo bloquea antes de escribir, también cuando GitLab responde por ello |
| Cualquier otra cosa | Intenta leerlo y bloquea la familia cuando GitLab la rechaza |

El código es `unavailable.setting` en los tres casos. Las demás familias continúan.
Para saber hasta qué punto se probaron estas familias, consulta
[LIM-09](../verification/risks-and-limits.md#limits).

<a id="what-depends-on-the-version"></a>
## Lo que depende de la versión

| Solicitado | Bloqueado en |
| --- | --- |
| Claves de despliegue en una regla de rama que todavía no existe | GitLab anterior a 18.11.0, salvo que sea Enterprise Edition |
| El evento `milestones` de un webhook | Antes de 18.2.0 para un proyecto, antes de 18.3.0 para un grupo |
| Una variable oculta nueva | Antes de 18.0.0 |

Cada una de ellas se aceptaría y después se ignoraría, o se guardaría de otra
forma. Una instancia anterior a 18.0.0 produce el aviso
`instance.unsupported-version`, y la ejecución continúa.

<a id="evidence"></a>
## Evidencia

- [`src/gitlab/instance.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/gitlab/instance.ts), [`src/gitlab/minimum-version.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/gitlab/minimum-version.ts), [`src/resources/premium.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/premium.ts)
- [`minimum-version.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/minimum-version.test.ts): "an instance older than the oldest supported version is warned about, not stopped"
- [`minimum-version.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/minimum-version.test.ts): "deploy keys are not put on a new rule where GitLab would ignore them"
- [`unlicensed.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/unlicensed.test.ts): "without a license, what needs one is blocked although GitLab answers for it"
- [`premium.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/premium.test.ts): "families that GitLab does not offer are blocked and the rest goes on"
