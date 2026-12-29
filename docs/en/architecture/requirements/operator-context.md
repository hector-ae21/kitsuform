---
title: Operator context
description: One state model of what the operator holds, and which Kitsuform use case moves from one state to the next.
---

Kitsuform keeps nothing between two runs. What remains is held by the operator: a
policy, a report or a file with a plan. This model names those situations. Each
use case moves the operator from one to another.

![State diagram from having no policy to a validated policy, and from there to findings, a presented plan, a saved plan and applied changes](../../../_assets/diagrams/operator-context.svg)

[Open the PlantUML source](../../../_assets/diagrams/sources/operator-context.puml)

## States

| State | What the operator holds |
| --- | --- |
| `NO_POLICY` | No policy that loads |
| `INSTANCE_KNOWN` | The version, edition and plan of GitLab, and the facts of the token |
| `POLICY_VALIDATED` | A policy that loads without a problem |
| `FINDINGS_REPORTED` | The projects that miss the audit rules |
| `PLAN_PRESENTED` | A plan on screen or as JSON |
| `PLAN_SAVED` | A file that `apply --plan` accepts for a limited time |
| `CHANGES_APPLIED` | One outcome for each change |

## Notes on the transitions

- `inspectInstance()` needs no policy, so it can be used at any time. The diagram
  shows it once.
- `applyPlan()` starts from the policy, not from a presented plan. It makes its own
  plan, shows it and asks.
- `applySavedPlan()` is the only transition that depends on the result of an
  earlier run.
- After any of the last four states the policy is still valid, so the operator can
  start again from `POLICY_VALIDATED`.
- `CHANGES_APPLIED` does not mean that every change was made. The outcomes say it.
