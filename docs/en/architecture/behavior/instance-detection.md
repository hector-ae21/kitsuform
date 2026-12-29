---
title: Instance, edition and plan detection
description: What Kitsuform learns of a GitLab instance, and what it blocks because of its version, its edition or its license.
nav: Instance detection
---

![Activity diagram that reads the GitLab metadata, derives version, edition and plan, and decides whether paid families are blocked without trying](../../../_assets/diagrams/instance-detection.svg)

[Open the PlantUML source](../../../_assets/diagrams/sources/instance-detection.puml)

## Three facts

| Fact | Source | When GitLab does not say it |
| --- | --- | --- |
| Version | `version` of `/metadata` | `unknown`, treated as an old one |
| Edition | `enterprise`, or a version that ends in `-ee` | `unknown`, treated as one that may ignore what it does not offer |
| Plan | `plan` of the same answer | Absent. Nothing is concluded from that. |

GitLab names its plan from version 19.6. GitLab.com does not name one.

## What needs a paid tier

These need GitLab Premium: push rules, approval settings, approval rules, protected
environments, and users, groups or several roles in a protected branch or tag. So do
the webhooks of a group.

| What is known | What Kitsuform does |
| --- | --- |
| Community Edition | Blocks it, by itself or because GitLab refuses it |
| The plan is `free` | Blocks it before writing, also when GitLab answers for it |
| Anything else | Tries to read it, and blocks the family when GitLab refuses |

The code is `unavailable.setting` in all three. The other families go on. For the
extent to which these families were tried, see
[LIM-09](../verification/risks-and-limits.md#limits).

## What depends on the version

| Requested | Blocked where |
| --- | --- |
| Deploy keys on a branch rule that does not exist yet | GitLab before 18.11.0, unless it is Enterprise Edition |
| The `milestones` event of a webhook | Before 18.2.0 for a project, before 18.3.0 for a group |
| A new hidden variable | Before 18.0.0 |

Each of these would be accepted and then ignored, or stored in another way. An
instance older than 18.0.0 gives the warning `instance.unsupported-version`, and the
run goes on.

## Evidence

- [`src/gitlab/instance.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/gitlab/instance.ts), [`src/gitlab/minimum-version.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/gitlab/minimum-version.ts), [`src/resources/premium.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/resources/premium.ts)
- [`minimum-version.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/minimum-version.test.ts): "an instance older than the oldest supported version is warned about, not stopped"
- [`minimum-version.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/minimum-version.test.ts): "deploy keys are not put on a new rule where GitLab would ignore them"
- [`unlicensed.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/unlicensed.test.ts): "without a license, what needs one is blocked although GitLab answers for it"
- [`premium.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/premium.test.ts): "families that GitLab does not offer are blocked and the rest goes on"
