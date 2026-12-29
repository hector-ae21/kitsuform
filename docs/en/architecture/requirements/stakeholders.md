---
title: Stakeholders
description: The people with an interest in what Kitsuform does, and the requirements that answer them.
---

| Stakeholder | Interest | Answered by |
| --- | --- | --- |
| Policy author | A wrong line is found before it reaches GitLab, with its place | [UC-01](use-cases/validate-configuration.md), BR-05 |
| Group operator | Nothing changes that was not shown, and nothing fails in silence | SAF-01, SAF-02, REL-01 |
| Change reviewer | What is applied is what was reviewed | [UC-09](use-cases/apply-saved-plan.md), SAF-05 |
| Project maintainer | A setting that the policy does not mention is left alone | BR-01 |
| Members and invited groups | Access is not taken away by surprise | BR-04, SAF-03, SAF-08 |
| Security reviewer | The credential and the secrets do not leak | SEC-01 to SEC-10 |
| Administrator of the instance | Requests are bounded, and limits are respected | REL-03, REL-04 |
| Author of an automation | Codes, fields and exit codes keep their meaning | USA-02, USA-03, SUP-01 |
| Contributor | One place for each responsibility | SUP-02, SUP-03 |

The identifiers are defined in the
[supplementary specification](supplementary-specification.md).
