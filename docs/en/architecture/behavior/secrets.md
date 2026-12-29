---
title: Secrets
description: How a secret goes from the environment to GitLab, how it is compared without being shown and where it never appears.
nav: Secrets handling
---

Two families need secrets: CI/CD variables and webhooks, for their tokens and, since
1.1.0, for an address that is itself a secret. The policy gives the name of an
environment variable, with `value_from`, `token_from` or `url_from`. It cannot name
the two variables that hold the token of Kitsuform.

![State diagram of a secret named in the policy, read from the environment, compared when GitLab returns it, and sent only if it differs, is new or rotated](../../../_assets/diagrams/secret-lifecycle.svg)

[Open the PlantUML source](../../../_assets/diagrams/sources/secret-lifecycle.puml)

## Comparing

| What GitLab returns | What Kitsuform does |
| --- | --- |
| The value of a variable | Compares the digests of both values, and shows only that they differ |
| Nothing, because the variable is hidden | Says nothing about the value, and writes it when `--rotate-secrets` is given |
| Whether a webhook has a token | Writes the token when it has none, or when `--rotate-secrets` is given |
| The address of a webhook | Looks for exactly the value of `url_from`, and creates a new webhook when none has it |

Writing another value over an existing one is `destructive`, because GitLab does not
keep the former one.

## Without the values

| Option | An environment variable that is absent |
| --- | --- |
| None | The difference is blocked with `missing.value` |
| `--allow-missing-values`, only for `plan` | The value is not compared, and the plan says how many were not. A webhook whose `url_from` variable is absent is left out, with the warning `webhooks.not-compared` |

The second form lets a merge request be planned by a job that has no secret. Such a
plan cannot be saved.

## Scoped variables of a group

GitLab can accept a variable of a group and drop its environment scope, which would
give the value to every environment. So the value is not in the first request:

![Sequence diagram that creates the variable with a random placeholder, checks the scope that GitLab gave, and only then writes the value](../../../_assets/diagrams/scoped-variable.svg)

[Open the PlantUML source](../../../_assets/diagrams/sources/scoped-variable.puml)

On Community Edition the variable is created with its value at once. A run that is
killed in the middle leaves a placeholder, not the secret. The
[limits](../verification/risks-and-limits.md#limits) say when the next plan notices
it.

## Where a secret does not appear

| Place | How it is kept out |
| --- | --- |
| Text and JSON output, and standard error | The token and every value read are replaced with `[redacted]` in free text |
| Saved plan | A plan whose texts hold one is not written |
| Errors about variables, webhooks and deploy keys | What GitLab answered is not quoted |
| URL of a webhook | Shown without what does not look like an ordinary word. From `url_from`, only the name of the variable is shown |
| Result of the library | The same concealment as the output |

A value of less than 8 characters gives the warning `secret.too-short`. One of less
than 4 is not replaced, because it would also be found in ordinary text.

## Evidence

- [`src/config/secrets.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/secrets.ts), [`src/resources/variables/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/variables/adapter.ts), [`src/resources/variables/scoped-create.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/variables/scoped-create.ts), [`src/resources/webhooks/adapter.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/webhooks/adapter.ts), [`src/report/conceal.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/report/conceal.ts)
- [`secrets.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/secrets.test.ts): "no command shows a secret when GitLab accepts everything"
- [`secrets.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/secrets.test.ts): "a saved plan and a failed library call hold no secret"
- [`families.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/families.test.ts): "a hidden value is written when it is created or rotated"
- [`scoped-variable.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/scoped-variable.test.ts): "the value goes to a scoped group variable only once GitLab shows the scope"
- [`webhook-url-from.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/webhook-url-from.test.ts): "no command, format or file shows any part of an address from url_from"
