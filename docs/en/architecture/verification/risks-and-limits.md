---
title: Risks and limits
description: What can still go wrong with a careful use of Kitsuform 1.x, what reduces it and what it does not do.
---

## Risks

| ID | Risk | What reduces it | What remains for the operator |
| --- | --- | --- | --- |
| RSK-01 | A policy asks for the wrong thing, and it is applied | A complete plan, a confirmation, a second one for destructive changes | Review the plan and the change of the policy |
| RSK-02 | Whoever changes the policy sends a secret elsewhere | The token of Kitsuform cannot be named, and a plan shows the names of the variables | Protect the branch that is applied, and give the job only the secrets it needs |
| RSK-03 | Someone changes GitLab between the last check and the write | Each family is read again just before | The change is overwritten. Avoid editing by hand during an apply. |
| RSK-04 | A run stops in the middle | An order that protects first, and no local state to repair | Run `plan` again, and look at what is left |
| RSK-05 | A saved plan or an artifact is read by others | File mode `0600`, and access from the Developer role in the component | Keep it as private as the projects, and delete it after use |
| RSK-06 | GitLab changes what an endpoint returns | Unknown answers are blocked or are an error, and a monthly run against Community Edition | Keep the version up to date |
| RSK-07 | The token can do more than is needed | `read_api` is enough to read, and `apply` refuses it before writing | Use two tokens, and the lowest role that works |
| RSK-08 | A guessed value is confirmed by a plan that shows no difference | The value is never shown | Do not let anyone who can propose a policy also choose the values of its variables |

## Limits

| ID | Limit | Effect |
| --- | --- | --- |
| LIM-01 | Nothing is undone | What was applied before a failure stays. See [ADR-011](../decisions/adr-011-no-rollback.md). |
| LIM-02 | A hidden value and the token of a webhook cannot be read | They are written when they are created or rotated, and drift is not noticed |
| LIM-03 | A run that is killed while it creates a scoped group variable leaves a placeholder | The next plan shows it as a different value, but not when the variable is hidden: remove it, or use `--rotate-secrets` |
| LIM-04 | A value of less than 4 characters is not concealed | It can be read if another text contains it |
| LIM-05 | A secret written in a description, a name or a title is part of that text | It is shown and saved, unless it is also a value read from the environment |
| LIM-06 | The shown form of a webhook URL written as `url` keeps ordinary words | A secret made of lowercase words would be shown. Name such an address with `url_from` |
| LIM-07 | A saved plan is applied only by the version that wrote it | After an update, make a new one |
| LIM-08 | A saved plan is not signed | It cannot prove who wrote it. It is compared with a fresh plan instead. |
| LIM-09 | The families of GitLab Premium were developed against the API reference of GitLab 19.7, and tried on Enterprise Edition without a license and against a local stand-in | They were not tried on GitLab Premium |
| LIM-10 | GitLab before 19.6, and GitLab.com, do not name the plan | A missing license is seen only when GitLab refuses |
| LIM-11 | Without a sufficient role, GitLab leaves out settings | They are blocked as unavailable. `Maintainer` reads every project setting, and changes of a group need `Owner`. |
| LIM-12 | A new share of the same run cannot be named by a protection | The next run can name it |
| LIM-13 | At most 5 MB for a saved plan, 1 MB for a policy file and 100 files for one load | Larger ones are refused |

## Evidence

- The [threat model](../../security/threat-model.md) and
  [compatibility](../../releases/compatibility.md)
- [Threat model](../../security/threat-model.md), [Compatibility](../../releases/compatibility.md), [How changes are applied](../../reference/apply-behavior.md)
- [`premium-safety.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/premium-safety.test.ts): "a group the policy shares the project with is named by the next run"
