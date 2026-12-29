---
title: Matriz de trazabilidad
description: Cada caso de uso y requisito de Kitsuform 1.x con el código que lo lleva a cabo y las pruebas que lo comprueban.
---

<a id="coverage"></a>
## Cobertura

| Palabra | Significado |
| --- | --- |
| Probado | Al menos una prueba comprueba el propio enunciado |
| Parcial | Las pruebas comprueban una parte, y la lectura del código cubre el resto |
| Pipeline | Lo comprueba un workflow o un script, no una prueba |
| Sin prueba | Solo la lectura del código lo demuestra |

Las pruebas se ejecutan contra un servidor local que se comporta como GitLab. Los
[límites](risks-and-limits.md#limits) dicen qué se probó en uno real.

<a id="use-cases"></a>
## Casos de uso

| Caso de uso | Comando | Código | Pruebas | Cobertura |
| --- | --- | --- | --- | --- |
| [UC-01](../requirements/use-cases/validate-configuration.md) | `config validate` | [`src/commands/config.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/config.ts), [`src/config/load.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/load.ts) | [`config.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/config.test.ts), [`cli.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/cli.test.ts) | Probado |
| [UC-02](../requirements/use-cases/inspect-configuration.md) | `inspect config` | [`src/commands/inspect-config.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/inspect-config.ts) | [`groups.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/groups.test.ts), [`families.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/families.test.ts) | Probado |
| [UC-03](../requirements/use-cases/inspect-instance.md) | `inspect instance` | [`src/commands/inspect.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/inspect.ts) | [`cli.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/cli.test.ts), [`minimum-version.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/minimum-version.test.ts) | Probado |
| [UC-04](../requirements/use-cases/init-configuration.md) | `init` | [`src/commands/init.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/init.ts), [`src/plan/snapshot.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/snapshot.ts) | [`init.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/init.test.ts), [`safeguards.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safeguards.test.ts), [`premium.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/premium.test.ts) | Probado |
| [UC-05](../requirements/use-cases/audit-projects.md) | `audit` | [`src/commands/audit.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/audit.ts) | [`cli.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/cli.test.ts) | Probado |
| [UC-06](../requirements/use-cases/plan-changes.md) | `plan` | [`src/commands/plan.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/plan.ts), [`src/plan/build.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/build.ts) | [`cli.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/cli.test.ts), [`shape.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/shape.test.ts), [`findings.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/findings.test.ts) | Probado |
| [UC-07](../requirements/use-cases/save-plan.md) | `plan --out` | [`src/plan/saved.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/saved.ts) | [`saved-plan.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/saved-plan.test.ts), [`safety.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safety.test.ts) | Probado |
| [UC-08](../requirements/use-cases/apply-plan.md) | `apply` | [`src/commands/apply.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/apply.ts), [`src/apply/group.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/apply/group.ts) | [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts), [`safety.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safety.test.ts), [`bridge.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/bridge.test.ts) | Probado |
| [UC-09](../requirements/use-cases/apply-saved-plan.md) | `apply --plan` | [`src/commands/apply.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/apply.ts), [`src/plan/saved.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/saved.ts) | [`saved-plan.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/saved-plan.test.ts), [`edges.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/edges.test.ts), [`safeguards.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safeguards.test.ts) | Probado |

<a id="families"></a>
## Familias

| Familia | Adaptador | Pruebas |
| --- | --- | --- |
| Ajustes de proyecto | [`src/resources/settings/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/settings/adapter.ts) | [`shape.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/shape.test.ts), [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts) |
| Ajustes de grupo | [`src/resources/group-settings/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/group-settings/adapter.ts) | [`groups.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/groups.test.ts) |
| Ramas protegidas | [`src/resources/protected-branches/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/protected-branches/adapter.ts) | [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts), [`premium.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/premium.test.ts) |
| Etiquetas protegidas | [`src/resources/protected-tags/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/protected-tags/adapter.ts) | [`bridge.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/bridge.test.ts), [`premium.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/premium.test.ts) |
| Labels | [`src/resources/labels/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/labels/adapter.ts) | [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts), [`safety.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safety.test.ts) |
| Miembros | [`src/resources/members/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/members/adapter.ts) | [`groups.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/groups.test.ts), [`safeguards.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safeguards.test.ts) |
| Grupos compartidos | [`src/resources/shares/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/shares/adapter.ts) | [`groups.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/groups.test.ts), [`safeguards.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safeguards.test.ts) |
| Variables de CI/CD | [`src/resources/variables/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/variables/adapter.ts) | [`families.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/families.test.ts), [`scoped-variable.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/scoped-variable.test.ts) |
| Webhooks | [`src/resources/webhooks/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/webhooks/adapter.ts) | [`families.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/families.test.ts), [`findings.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/findings.test.ts), [`webhook-url-from.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/webhook-url-from.test.ts) |
| Claves de despliegue | [`src/resources/deploy-keys/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/deploy-keys/adapter.ts) | [`families.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/families.test.ts), [`findings.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/findings.test.ts) |
| Reglas de push | [`src/resources/push-rules/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/push-rules/adapter.ts) | [`premium.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/premium.test.ts) |
| Ajustes de aprobación | [`src/resources/approvals/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/approvals/adapter.ts) | [`premium.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/premium.test.ts), [`premium-safety.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/premium-safety.test.ts) |
| Reglas de aprobación | [`src/resources/approval-rules/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/approval-rules/adapter.ts) | [`premium.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/premium.test.ts), [`premium-safety.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/premium-safety.test.ts) |
| Entornos protegidos | [`src/resources/protected-environments/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/protected-environments/adapter.ts) | [`premium.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/premium.test.ts), [`premium-safety.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/premium-safety.test.ts) |

<a id="requirements"></a>
## Requisitos

Los títulos de las pruebas están en la
[especificación complementaria](../requirements/supplementary-specification.md).

| Requisito | Casos de uso | Código | Cobertura |
| --- | --- | --- | --- |
| BR-01 | UC-06, UC-08 | [`src/plan/build.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/build.ts) | Probado |
| BR-02 | UC-02, UC-06 | [`src/config/merge.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/merge.ts), [`src/config/resolve.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/resolve.ts) | Probado |
| BR-03 | UC-01, UC-06 | [`src/config/validate.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/validate.ts), [`src/plan/walk.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/walk.ts), [`src/plan/tree.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/tree.ts) | Probado |
| BR-04 | UC-06, UC-08 | [`src/resources/members/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/members/adapter.ts), [`src/resources/shares/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/shares/adapter.ts) | Probado |
| BR-05 | UC-01 | [`src/config/validate.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/validate.ts) | Probado |
| BR-06 | UC-02, UC-05, UC-06 | [`src/config/resolve.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/resolve.ts) | Sin prueba |
| BR-07 | UC-05, UC-06 | [`src/plan/walk.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/walk.ts) | Probado |
| BR-08 | UC-05 | [`src/commands/audit.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/audit.ts) | Probado |
| BR-09 | UC-08 | [`src/resources/registry.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/registry.ts) | Sin prueba |
| BR-10 | UC-04 | [`src/plan/snapshot.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/snapshot.ts) | Probado |
| SAF-01 | Todos | [`src/gitlab/client.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/gitlab/client.ts), [`src/apply/execute.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/apply/execute.ts) | Probado |
| SAF-02, SAF-03 | UC-08, UC-09 | [`src/cli/confirm.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/cli/confirm.ts) | Probado |
| SAF-04, SAF-06, SAF-07 | UC-08, UC-09 | [`src/apply/group.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/apply/group.ts) | Probado |
| SAF-05, SAF-11 | UC-07, UC-09 | [`src/plan/saved.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/saved.ts) | Probado |
| SAF-08 | UC-06, UC-08 | [`src/resources/members/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/members/adapter.ts) | Probado |
| SAF-09 | UC-08 | [`src/resources/protected-branches/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/protected-branches/adapter.ts), [`src/resources/protected-tags/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/protected-tags/adapter.ts) | Probado |
| SAF-10 | UC-06 | [`src/resources/grants.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/grants.ts), [`src/resources/premium.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/premium.ts) | Probado |
| SEC-01, SEC-09 | Todos los que contactan con GitLab | [`src/gitlab/address.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/gitlab/address.ts) | Probado |
| SEC-02 | UC-01 | [`src/config/credential-scan.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/credential-scan.ts) | Probado |
| SEC-03 | Todos los que contactan con GitLab | [`src/gitlab/client.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/gitlab/client.ts) | Probado |
| SEC-04 | Todos | [`src/report/conceal.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/report/conceal.ts), [`src/cli.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/cli.ts) | Probado |
| SEC-05 | UC-01 | [`src/config/shape.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/shape.ts) | Probado |
| SEC-06 | Todos | [`src/report/format.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/report/format.ts) | Probado |
| SEC-07 | UC-08 | [`src/resources/variables/scoped-create.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/variables/scoped-create.ts) | Probado |
| SEC-08 | UC-06, UC-08 | [`src/gitlab/client.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/gitlab/client.ts) | Probado |
| SEC-10 | UC-06 | [`templates/plan.yml`](https://github.com/hector-ae21/kitsuform/blob/v1.x/templates/plan.yml) | Probado |
| USA-01 | Todos | [`src/cli/arguments.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/cli/arguments.ts) | Probado |
| USA-02 | Todos menos UC-04 | [`src/report/schema.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/report/schema.ts) | Probado |
| USA-03 | Todos | [`src/exit.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/exit.ts) | Probado |
| USA-04, USA-05 | UC-08, UC-09 | [`src/cli/confirm.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/cli/confirm.ts) | Probado |
| REL-01, REL-02 | UC-08, UC-09 | [`src/apply/group.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/apply/group.ts), [`src/gitlab/client.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/gitlab/client.ts) | Probado |
| REL-03, REL-04, REL-06 | Todos los que contactan con GitLab | [`src/gitlab/client.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/gitlab/client.ts) | Probado |
| REL-05 | UC-05, UC-06, UC-08 | [`src/plan/walk.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/walk.ts), [`src/apply/group.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/apply/group.ts) | Probado |
| SUP-01, SUP-04 | Todos | [`test/fixtures/contract/1.0`](https://github.com/hector-ae21/kitsuform/tree/v1.x/test/fixtures/contract/1.0), [`src/codes.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/codes.ts) | Parcial: el ejecutable tiene dos códigos propios |
| SUP-02 | Todos | [`scripts/verify-source-policy.mjs`](https://github.com/hector-ae21/kitsuform/blob/v1.x/scripts/verify-source-policy.mjs) | Probado |
| SUP-03 | UC-01 | [`src/config/shape.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/shape.ts) | Probado |
| SUP-05 | Ninguno | [`scripts/check-coverage.mjs`](https://github.com/hector-ae21/kitsuform/blob/v1.x/scripts/check-coverage.mjs) | Pipeline |
| COM-01, COM-04 | Todos los que contactan con GitLab | [`src/gitlab/minimum-version.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/gitlab/minimum-version.ts) | Probado |
| COM-02 | Todos | [`bin/kitsuform.js`](https://github.com/hector-ae21/kitsuform/blob/v1.x/bin/kitsuform.js) | Sin prueba |
| COM-03 | UC-04, UC-06, UC-08 | [`src/resources/premium.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/premium.ts) | Parcial: no se probó en GitLab Premium |
