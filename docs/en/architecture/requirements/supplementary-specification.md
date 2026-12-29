---
title: Supplementary specification
description: The rules and quality requirements that hold in every use case of Kitsuform 1.x, each with an identifier and its evidence.
---

The [use-case specifications](use-cases/index.md) say what happens in each
conversation. This page collects what has to hold in all of them.

## How to read it

- Each statement can be checked: a test, a file or a workflow can show it to be
  false.
- The evidence quotes the title of a test and links to its file.
- "Gap" marks what no test shows. It means that the evidence is reading the code,
  not that the behavior is wrong.

The [traceability matrix](../verification/traceability-matrix.md) relates the same
identifiers to source files and use cases.

## Business rules

| ID | Requirement | Evidence |
| --- | --- | --- |
| BR-01 | What the policy does not declare is neither compared nor changed. | [`shape.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/shape.test.ts): "every key is compared when equal, different and absent" |
| BR-02 | A later layer wins over an earlier one, a list replaces a list, and `null` removes a value. | [`edges.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/edges.test.ts): "a later layer replaces a list, and null removes it" |
| BR-03 | An unknown key, value, type, project or subgroup is an error. | [`config.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/config.test.ts): "an unknown key names its line and the closest key"; [`cli.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/cli.test.ts): "a declared project the group does not have is an error"; [`groups.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/groups.test.ts): "a declared subgroup that does not exist stops its group" |
| BR-04 | Access that is not listed is removed only in `exact` mode. | [`groups.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/groups.test.ts): "a project takes members and shares from its layers"; [`groups.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/groups.test.ts): "exact members never remove the token, bots or the last owner" |
| BR-05 | The problems of a policy are reported together, each with its place, and without repeating a wrong value. | [`config.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/config.test.ts): "wrong values and types say what is accepted without repeating them" |
| BR-06 | The type of a project comes only from the policy. | [`src/config/resolve.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/resolve.ts). Gap: no test is about this alone. |
| BR-07 | What is skipped is named, and what is excluded is counted. | [`cli.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/cli.test.ts): "plan lists changes, blocked, skipped and excluded" |
| BR-08 | An audit never takes a missing attribute for a pass. | [`cli.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/cli.test.ts): "audit without rules says so, and a missing attribute is not a pass" |
| BR-09 | No group or project is created, deleted, moved or renamed. | [`src/resources/registry.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/registry.ts): no family does it. Gap: no test. |
| BR-10 | The policy that `init` writes asks for what GitLab holds. | [`init.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/init.test.ts): "init writes a policy that asks for what GitLab holds" |

## Safety

| ID | Requirement | Evidence |
| --- | --- | --- |
| SAF-01 | Only `apply` writes. The other commands send `GET` requests only. | [`cli.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/cli.test.ts): "every read command sends only GET"; [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts): "plan and audit send only GET, even with branch rules to change" |
| SAF-02 | Nothing is written without a confirmation. | [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts): "without a yes nothing is written" |
| SAF-03 | A destructive change needs an authorization of its own. | [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts): "a destructive change needs more than --yes" |
| SAF-04 | A change that is no longer the one that was shown is not written. | [`safety.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safety.test.ts): "what changed while the question was open is not written"; [`safeguards.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safeguards.test.ts): "a project moved between the plan and the write is not written" |
| SAF-05 | A saved plan is applied as it was reviewed, or not at all. | [`saved-plan.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/saved-plan.test.ts): "a saved plan is refused as a whole when anything differs"; [`safeguards.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safeguards.test.ts): "a saved plan is refused when a name now belongs to another id" |
| SAF-06 | A removal waits for the other changes of its family. | [`safety.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safety.test.ts): "a removal waits until everything else of its family was applied" |
| SAF-07 | A wider visibility waits for the rest of its target. | [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts): "a wider visibility waits for everything else in the project"; [`safeguards.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safeguards.test.ts): "a group widens only when everything else of it was applied" |
| SAF-08 | The user of the token, bots and the last owner are not removed. | [`groups.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/groups.test.ts): "exact members never remove the token, bots or the last owner"; [`safeguards.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safeguards.test.ts): "only active people count as owners, and not for less time" |
| SAF-09 | Changing a branch rule never leaves the branch unprotected, and replacing a tag rule never opens the tags. | [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts): "branch rules change in place, keeping deploy keys and force push"; [`bridge.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/bridge.test.ts): "stopping after any request of the bridge leaves it guarded and recoverable" |
| SAF-10 | What cannot be applied or read is reported, not left out. | [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts): "a branch rule that cannot be rewritten safely is left alone"; [`premium-safety.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/premium-safety.test.ts): "what GitLab leaves out of a protection is unreadable" |
| SAF-11 | A saved plan expires, and only a complete one is saved. | [`saved-plan.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/saved-plan.test.ts): "a saved plan expires, and only a complete one is saved" |

## Security

| ID | Requirement | Evidence |
| --- | --- | --- |
| SEC-01 | The policy cannot choose where the token is sent. | [`cli.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/cli.test.ts): "the address comes from --host, then the variables, never the file" |
| SEC-02 | A policy that holds a GitLab token is refused, and the token is not repeated. | [`config.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/config.test.ts): "anything shaped like a token is refused and not repeated" |
| SEC-03 | The token follows no redirect and no page of another origin. | [`client.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/client.test.ts): "does not send the token to a next page elsewhere" |
| SEC-04 | The token and the values of the secrets are removed from every output. | [`secrets.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/secrets.test.ts): "no command shows a secret when GitLab accepts everything"; [`library-and-failures.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/library-and-failures.test.ts): "what the library returns holds neither the token nor a value of the policy"; [`webhook-url-from.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/webhook-url-from.test.ts): "no command, format or file shows any part of an address from url_from" |
| SEC-05 | A secret cannot be written in clear where the policy expects one. | [`families.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/families.test.ts): "the file refuses what would put a secret in it, without repeating it" |
| SEC-06 | Text from GitLab cannot control the terminal. | [`cli.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/cli.test.ts): "hostile names are escaped in text and the token is redacted"; [`safety.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safety.test.ts): "JSON output holds no raw control or bidirectional character" |
| SEC-07 | Unless GitLab says it is Community Edition, the value of a new scoped group variable is sent only after GitLab shows its scope. | [`scoped-variable.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/scoped-variable.test.ts): "the value goes to a scoped group variable only once GitLab shows the scope" |
| SEC-08 | What GitLab answers about a secret is not quoted. | [`families.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/families.test.ts): "what GitLab says about a secret is never quoted" |
| SEC-09 | Only HTTPS is used, except on the local machine. | [`client.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/client.test.ts): "only https, or http on the loopback, without credentials" |
| SEC-10 | The CI/CD component installs the package without the variables of the job. | [`template.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/template.test.ts): "the job installs without the variables of the job and prints no plan" |

## Usability

| ID | Requirement | Evidence |
| --- | --- | --- |
| USA-01 | An option that a command does not use is refused, not ignored. | [`cli.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/cli.test.ts): "usage errors are exit 2, also as JSON" |
| USA-02 | With `--format json`, standard output is one document that follows a published schema. | [`minimum-version.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/minimum-version.test.ts): "warnings are in the JSON document, which always has the list"; [`contract.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/contract.test.ts): "a removed or widened output field fails, and a new field or code passes" |
| USA-03 | The exit code is the worst situation of the run, in a fixed order. | [`cli.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/cli.test.ts): "exit precedence across groups and projects" |
| USA-04 | The question names the instance and is asked beside the plan. | [`safety.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safety.test.ts): "the plan is shown where the question is asked, with the instance" |
| USA-05 | When nothing differs, nothing is asked. | [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts): "nothing to change asks nothing, and text reports each outcome" |

## Reliability

| ID | Requirement | Evidence |
| --- | --- | --- |
| REL-01 | Each write is read back, and a success that GitLab did not carry out is a failure. | [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts): "a success GitLab did not carry out is a failure, for every kind of write" |
| REL-02 | A write without a clear answer is not sent again. | [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts): "an unknown answer is settled by reading again, and never sent twice"; [`groups.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/groups.test.ts): "a write is repeated after 429 only" |
| REL-03 | A read is tried up to four times, and waits what GitLab asks for, up to a minute. | [`client.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/client.test.ts): "retries 429 and 5xx, honoring Retry-After up to a minute"; [`client.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/client.test.ts): "gives up after four attempts and does not retry other errors" |
| REL-04 | The requests at the same time never exceed `--concurrency`. | [`client.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/client.test.ts): "keeps to the concurrency limit and to a path prefix" |
| REL-05 | A failure in one group, project or family does not stop the others. | [`premium.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/premium.test.ts): "a write GitLab refuses fails that family only"; [`cli.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/cli.test.ts): "exit precedence across groups and projects" |
| REL-06 | An incomplete list is an error. | [`client.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/client.test.ts): "reads once more when the total differs, then fails" |

## Supportability

| ID | Requirement | Evidence |
| --- | --- | --- |
| SUP-01 | What `1.0` published is compared with recorded files. | [`contract.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/contract.test.ts): "commands, options, defaults and variables are those of 1.0"; "what the package root exports is kept" |
| SUP-02 | Only one module contacts GitLab. | [`source-policy.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/source-policy.test.ts): "reserved names, comments and private references are refused" |
| SUP-03 | The keys of the policy are written in one place. | [`shape.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/shape.test.ts): "the published schema accepts a policy with every key and refuses a typo" |
| SUP-04 | Every code is registered and documented. | [`contract.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/contract.test.ts): "the registry lists exactly the codes of the source"; [`minimum-version.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/minimum-version.test.ts): "every code is listed in the documentation of the commands" |
| SUP-05 | The tests cover at least 99 % of the lines and functions and 95 % of the branches. | [`scripts/coverage-floor.json`](https://github.com/hector-ae21/kitsuform/blob/v1.x/scripts/coverage-floor.json), checked in each pull request |

## Compatibility

| ID | Requirement | Evidence |
| --- | --- | --- |
| COM-01 | GitLab 18.0.0 or newer. An older one is warned about. | [`minimum-version.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/minimum-version.test.ts): "an instance older than the oldest supported version is warned about, not stopped" |
| COM-02 | Node.js 24 or newer for the npm package. Its command refuses an older one. | [`bin/kitsuform.js`](https://github.com/hector-ae21/kitsuform/blob/v1.x/bin/kitsuform.js). Gap: no test runs an older version. |
| COM-03 | What the edition or the license does not offer is blocked, and the rest goes on. | [`premium.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/premium.test.ts): "families that GitLab does not offer are blocked and the rest goes on"; [`unlicensed.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/unlicensed.test.ts): "without a license, what is free is planned as with one" |
| COM-04 | What an old version would accept and ignore is blocked. | [`minimum-version.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/minimum-version.test.ts): "a webhook event that the instance does not have is blocked, not written"; [`scoped-variable.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/scoped-variable.test.ts): "where the version or edition is unknown, what old versions ignore is blocked" |
