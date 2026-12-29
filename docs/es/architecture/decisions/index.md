---
title: Decisiones de arquitectura
description: Las decisiones que dan forma a Kitsuform 1.x, cada una con sus consecuencias y la evidencia pública que la respalda.
nav: Introducción a las decisiones
---

Cada registro dice qué se decidió, qué se deriva de ello, dónde se puede ver en el
código y la primera versión que lo muestra.

| Registro | Decisión | Se ve por primera vez en |
| --- | --- | --- |
| [ADR-001](adr-001-omission-means-unmanaged.md) | Omitir significa no gestionar | `0.1.0` |
| [ADR-002](adr-002-no-local-state.md) | Sin estado local | `0.1.0` |
| [ADR-003](adr-003-block-what-cannot-be-proven.md) | Bloquear lo que no se puede aplicar ni demostrar | `0.1.0` |
| [ADR-004](adr-004-the-policy-never-chooses-the-host.md) | La política nunca elige el host | `0.1.0` |
| [ADR-005](adr-005-bind-a-saved-plan.md) | Vincular un plan guardado y compararlo con uno nuevo | `0.2.0` |
| [ADR-006](adr-006-read-again-and-read-back.md) | Leer de nuevo antes de escribir y releer después | `0.2.0` |
| [ADR-007](adr-007-name-secrets-by-variable.md) | Nombrar los secretos por su variable de entorno | `0.4.0` |
| [ADR-008](adr-008-one-adapter-per-family.md) | Un adaptador por cada familia | `0.2.0` |
| [ADR-009](adr-009-graphql-for-branch-rules.md) | GraphQL solo para cambiar una regla de rama sin sustituirla | `0.2.0` |
| [ADR-010](adr-010-removals-last-and-authorized.md) | Las bajas van al final y las pérdidas necesitan su propio sí | `0.2.0` |
| [ADR-011](adr-011-no-rollback.md) | Sin reversión | `0.2.0` |
| [ADR-012](adr-012-one-shape-for-the-policy.md) | Una sola estructura para el cargador, el esquema y la documentación | `0.1.0` |
| [ADR-013](adr-013-prove-the-scope-first.md) | Demostrar el ámbito antes de enviar el valor | `1.0.0` |
| [ADR-014](adr-014-replace-tag-rules-under-a-lock.md) | Sustituir una regla de etiqueta bajo un bloqueo temporal | `0.2.0` |
| [ADR-015](adr-015-compare-the-contract.md) | Comparar cada versión con el contrato registrado | `1.0.0` |
| [ADR-016](adr-016-no-special-cases.md) | Sin casos especiales para una empresa o un lenguaje | `0.1.0` |

<a id="changing-a-decision"></a>
## Cambiar una decisión

Una decisión que deja de cumplirse recibe un registro nuevo que nombra al que
sustituye. El antiguo permanece, con su estado cambiado.
