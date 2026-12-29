---
title: Traceability matrix
description: Each use case and requirement of Kitsuform 1.x with the code that carries it out and the tests that check it.
---

## Coverage

| Word | Meaning |
| --- | --- |
| Tested | At least one test checks the statement itself |
| Partial | Tests check a part, and reading the code covers the rest |
| Pipeline | A workflow or a script checks it, not a test |
| Gap | Only reading the code shows it |

The tests run against a local server that behaves like GitLab. The
[limits](risks-and-limits.md#limits) say what was tried on a real one.

## Use cases

| Use case | Command | Source | Tests | Coverage |
| --- | --- | --- | --- | --- |
| [UC-01](../requirements/use-cases/validate-configuration.md) | `config validate` | [`src/commands/config.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/config.ts), [`src/config/load.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/load.ts) | [`config.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/config.test.ts), [`cli.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/cli.test.ts) | Tested |
| [UC-02](../requirements/use-cases/inspect-configuration.md) | `inspect config` | [`src/commands/inspect-config.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/inspect-config.ts) | [`groups.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/groups.test.ts), [`families.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/families.test.ts) | Tested |
| [UC-03](../requirements/use-cases/inspect-instance.md) | `inspect instance` | [`src/commands/inspect.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/inspect.ts) | [`cli.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/cli.test.ts), [`minimum-version.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/minimum-version.test.ts) | Tested |
| [UC-04](../requirements/use-cases/init-configuration.md) | `init` | [`src/commands/init.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/init.ts), [`src/plan/snapshot.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/snapshot.ts) | [`init.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/init.test.ts), [`safeguards.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safeguards.test.ts), [`premium.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/premium.test.ts) | Tested |
| [UC-05](../requirements/use-cases/audit-projects.md) | `audit` | [`src/commands/audit.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/audit.ts) | [`cli.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/cli.test.ts) | Tested |
| [UC-06](../requirements/use-cases/plan-changes.md) | `plan` | [`src/commands/plan.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/plan.ts), [`src/plan/build.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/build.ts) | [`cli.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/cli.test.ts), [`shape.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/shape.test.ts), [`findings.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/findings.test.ts) | Tested |
| [UC-07](../requirements/use-cases/save-plan.md) | `plan --out` | [`src/plan/saved.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/saved.ts) | [`saved-plan.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/saved-plan.test.ts), [`safety.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safety.test.ts) | Tested |
| [UC-08](../requirements/use-cases/apply-plan.md) | `apply` | [`src/commands/apply.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/apply.ts), [`src/apply/group.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/apply/group.ts) | [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts), [`safety.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safety.test.ts), [`bridge.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/bridge.test.ts) | Tested |
| [UC-09](../requirements/use-cases/apply-saved-plan.md) | `apply --plan` | [`src/commands/apply.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/apply.ts), [`src/plan/saved.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/saved.ts) | [`saved-plan.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/saved-plan.test.ts), [`edges.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/edges.test.ts), [`safeguards.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safeguards.test.ts) | Tested |

## Families

| Family | Adapter | Tests |
| --- | --- | --- |
| Project settings | [`src/resources/settings/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/settings/adapter.ts) | [`shape.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/shape.test.ts), [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts) |
| Group settings | [`src/resources/group-settings/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/group-settings/adapter.ts) | [`groups.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/groups.test.ts) |
| Protected branches | [`src/resources/protected-branches/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/protected-branches/adapter.ts) | [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts), [`premium.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/premium.test.ts) |
| Protected tags | [`src/resources/protected-tags/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/protected-tags/adapter.ts) | [`bridge.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/bridge.test.ts), [`premium.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/premium.test.ts) |
| Labels | [`src/resources/labels/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/labels/adapter.ts) | [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts), [`safety.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safety.test.ts) |
| Members | [`src/resources/members/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/members/adapter.ts) | [`groups.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/groups.test.ts), [`safeguards.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safeguards.test.ts) |
| Shared groups | [`src/resources/shares/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/shares/adapter.ts) | [`groups.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/groups.test.ts), [`safeguards.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safeguards.test.ts) |
| CI/CD variables | [`src/resources/variables/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/variables/adapter.ts) | [`families.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/families.test.ts), [`scoped-variable.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/scoped-variable.test.ts) |
| Webhooks | [`src/resources/webhooks/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/webhooks/adapter.ts) | [`families.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/families.test.ts), [`findings.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/findings.test.ts), [`webhook-url-from.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/webhook-url-from.test.ts) |
| Deploy keys | [`src/resources/deploy-keys/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/deploy-keys/adapter.ts) | [`families.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/families.test.ts), [`findings.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/findings.test.ts) |
| Push rules | [`src/resources/push-rules/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/push-rules/adapter.ts) | [`premium.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/premium.test.ts) |
| Approval settings | [`src/resources/approvals/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/approvals/adapter.ts) | [`premium.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/premium.test.ts), [`premium-safety.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/premium-safety.test.ts) |
| Approval rules | [`src/resources/approval-rules/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/approval-rules/adapter.ts) | [`premium.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/premium.test.ts), [`premium-safety.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/premium-safety.test.ts) |
| Protected environments | [`src/resources/protected-environments/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/protected-environments/adapter.ts) | [`premium.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/premium.test.ts), [`premium-safety.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/premium-safety.test.ts) |

## Requirements

The titles of the tests are in the
[supplementary specification](../requirements/supplementary-specification.md).

| Requirement | Use cases | Source | Coverage |
| --- | --- | --- | --- |
| BR-01 | UC-06, UC-08 | [`src/plan/build.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/build.ts) | Tested |
| BR-02 | UC-02, UC-06 | [`src/config/merge.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/merge.ts), [`src/config/resolve.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/resolve.ts) | Tested |
| BR-03 | UC-01, UC-06 | [`src/config/validate.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/validate.ts), [`src/plan/walk.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/walk.ts), [`src/plan/tree.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/tree.ts) | Tested |
| BR-04 | UC-06, UC-08 | [`src/resources/members/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/members/adapter.ts), [`src/resources/shares/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/shares/adapter.ts) | Tested |
| BR-05 | UC-01 | [`src/config/validate.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/validate.ts) | Tested |
| BR-06 | UC-02, UC-05, UC-06 | [`src/config/resolve.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/resolve.ts) | Gap |
| BR-07 | UC-05, UC-06 | [`src/plan/walk.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/walk.ts) | Tested |
| BR-08 | UC-05 | [`src/commands/audit.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/commands/audit.ts) | Tested |
| BR-09 | UC-08 | [`src/resources/registry.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/registry.ts) | Gap |
| BR-10 | UC-04 | [`src/plan/snapshot.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/snapshot.ts) | Tested |
| SAF-01 | All | [`src/gitlab/client.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/gitlab/client.ts), [`src/apply/execute.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/apply/execute.ts) | Tested |
| SAF-02, SAF-03 | UC-08, UC-09 | [`src/cli/confirm.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/cli/confirm.ts) | Tested |
| SAF-04, SAF-06, SAF-07 | UC-08, UC-09 | [`src/apply/group.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/apply/group.ts) | Tested |
| SAF-05, SAF-11 | UC-07, UC-09 | [`src/plan/saved.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/saved.ts) | Tested |
| SAF-08 | UC-06, UC-08 | [`src/resources/members/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/members/adapter.ts) | Tested |
| SAF-09 | UC-08 | [`src/resources/protected-branches/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/protected-branches/adapter.ts), [`src/resources/protected-tags/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/protected-tags/adapter.ts) | Tested |
| SAF-10 | UC-06 | [`src/resources/grants.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/grants.ts), [`src/resources/premium.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/premium.ts) | Tested |
| SEC-01, SEC-09 | All that contact GitLab | [`src/gitlab/address.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/gitlab/address.ts) | Tested |
| SEC-02 | UC-01 | [`src/config/credential-scan.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/credential-scan.ts) | Tested |
| SEC-03 | All that contact GitLab | [`src/gitlab/client.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/gitlab/client.ts) | Tested |
| SEC-04 | All | [`src/report/conceal.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/report/conceal.ts), [`src/cli.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/cli.ts) | Tested |
| SEC-05 | UC-01 | [`src/config/shape.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/shape.ts) | Tested |
| SEC-06 | All | [`src/report/format.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/report/format.ts) | Tested |
| SEC-07 | UC-08 | [`src/resources/variables/scoped-create.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/variables/scoped-create.ts) | Tested |
| SEC-08 | UC-06, UC-08 | [`src/gitlab/client.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/gitlab/client.ts) | Tested |
| SEC-10 | UC-06 | [`templates/plan.yml`](https://github.com/hector-ae21/kitsuform/blob/v1.x/templates/plan.yml) | Tested |
| USA-01 | All | [`src/cli/arguments.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/cli/arguments.ts) | Tested |
| USA-02 | All but UC-04 | [`src/report/schema.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/report/schema.ts) | Tested |
| USA-03 | All | [`src/exit.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/exit.ts) | Tested |
| USA-04, USA-05 | UC-08, UC-09 | [`src/cli/confirm.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/cli/confirm.ts) | Tested |
| REL-01, REL-02 | UC-08, UC-09 | [`src/apply/group.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/apply/group.ts), [`src/gitlab/client.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/gitlab/client.ts) | Tested |
| REL-03, REL-04, REL-06 | All that contact GitLab | [`src/gitlab/client.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/gitlab/client.ts) | Tested |
| REL-05 | UC-05, UC-06, UC-08 | [`src/plan/walk.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/walk.ts), [`src/apply/group.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/apply/group.ts) | Tested |
| SUP-01, SUP-04 | All | [`test/fixtures/contract/1.0`](https://github.com/hector-ae21/kitsuform/tree/v1.x/test/fixtures/contract/1.0), [`src/codes.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/codes.ts) | Partial: the executable has two codes of its own |
| SUP-02 | All | [`scripts/verify-source-policy.mjs`](https://github.com/hector-ae21/kitsuform/blob/v1.x/scripts/verify-source-policy.mjs) | Tested |
| SUP-03 | UC-01 | [`src/config/shape.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/shape.ts) | Tested |
| SUP-05 | None | [`scripts/check-coverage.mjs`](https://github.com/hector-ae21/kitsuform/blob/v1.x/scripts/check-coverage.mjs) | Pipeline |
| COM-01, COM-04 | All that contact GitLab | [`src/gitlab/minimum-version.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/gitlab/minimum-version.ts) | Tested |
| COM-02 | All | [`bin/kitsuform.js`](https://github.com/hector-ae21/kitsuform/blob/v1.x/bin/kitsuform.js) | Gap |
| COM-03 | UC-04, UC-06, UC-08 | [`src/resources/premium.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/premium.ts) | Partial: not tried on GitLab Premium |
