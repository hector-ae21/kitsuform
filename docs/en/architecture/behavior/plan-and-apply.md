---
title: Plan and apply
description: How a difference becomes a change, in which order changes are written, and how each one is checked before and after.
---

![Sequence diagram of apply, which loads the policy, opens a session, plans with GET requests, asks, then reads, writes and reads back each family](../../../_assets/diagrams/plan-apply-sequence.svg)

[Open the PlantUML source](../../../_assets/diagrams/sources/plan-apply-sequence.puml)

`plan` is the same sequence up to the point where the plan is shown. `apply` never
uses the plan of an earlier `plan`, unless it is given as a file.

## Classifying a difference

| Situation | Result |
| --- | --- |
| GitLab holds what is asked | Nothing |
| It differs and can be changed | A change, with its action and risk |
| It cannot be changed safely | Blocked, with a `conflict.*` code |
| A name does not exist | Blocked, with an `unknown.*` code |
| GitLab does not offer it, or did not return it | Blocked, with `unavailable.setting` or `gitlab.unreadable` |
| An environment variable is absent | Blocked, with `missing.value` |

The [codes](../../reference/codes.md) are listed with their remedies.

## Order of the writes

![Activity diagram where groups are written from the top down, projects one after another by family, and narrower visibility of groups at the end](../../../_assets/diagrams/change-order.svg)

[Open the PlantUML source](../../../_assets/diagrams/sources/change-order.puml)

Three rules explain the order:

- What gives access or narrows it waits for what protects. A wider visibility goes
  last, and only when everything else of that target was applied.
- In a list, additions and updates go before removals. A removal is made only when
  the rest of its family was applied.
- What names something goes after what creates it, such as a branch rule that names
  a deploy key.

A change that waits for one that was not applied is `blocked.prerequisite`.

## One family

![Activity diagram that checks the prerequisites, reads and plans the family again, sends the write, reads back and decides the outcome](../../../_assets/diagrams/family-write.svg)

[Open the PlantUML source](../../../_assets/diagrams/sources/family-write.puml)

| Step | If it goes wrong |
| --- | --- |
| Its prerequisites were applied | `blocked.prerequisite` |
| The path of the target is the same | `conflict.changed` |
| A new plan of the family gives the same change | `conflict.changed` for that change; the others go on |
| GitLab accepts the write | `failed`, with the code of the request |
| Reading back shows the change | `failed`, with `verify.mismatch` or `verify.unreadable` |

After an error of the network or of the server nobody knows whether the write
happened. Reading back decides it. The write is not sent again: only an answer 429,
which says that nothing was done, is followed by another attempt.

## Branch and tag rules

A protected branch is changed in place, so it is never without protection. With one
role for each side, the change goes through GraphQL. With lists of roles, users and
groups, it goes through REST, entry by entry.

GitLab has no way to edit a protected tag. The rule is replaced under a temporary
one that locks the same tags:

![Sequence diagram that creates a temporary rule, deletes the old one, creates the new one and deletes the temporary rule, reading back after each step](../../../_assets/diagrams/tag-replacement.svg)

[Open the PlantUML source](../../../_assets/diagrams/sources/tag-replacement.puml)

A run that stops in the middle leaves the tags locked, or the old or the new rule in
place. The next plan shows the temporary rule, and the next apply removes it. See
[ADR-014](../decisions/adr-014-replace-tag-rules-under-a-lock.md).

## Applying a saved plan

![Activity diagram that checks the schema, the version, the policy, the expiry, the instance and the user, and then compares a fresh plan](../../../_assets/diagrams/saved-plan-verification.svg)

[Open the PlantUML source](../../../_assets/diagrams/sources/saved-plan-verification.puml)

The comparison covers every change and every blocked difference, in a canonical form.
It also covers the ids of the users and groups that protections, approval rules and
environments name, so a name that now belongs to someone else is noticed.

## Evidence

- [`src/plan/build.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/build.ts), [`src/apply/execute.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/apply/execute.ts), [`src/apply/group.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/apply/group.ts), [`src/plan/saved.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/saved.ts)
- [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts): "a first apply makes every change, and the second plan is empty"
- [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts): "a success GitLab did not carry out is a failure, for every kind of write"
- [`safety.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safety.test.ts): "what changed while the question was open is not written"
- [`bridge.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/bridge.test.ts): "stopping after any request of the bridge leaves it guarded and recoverable"
- [`saved-plan.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/saved-plan.test.ts): "a saved plan is refused as a whole when anything differs"
