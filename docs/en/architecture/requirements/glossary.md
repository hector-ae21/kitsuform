---
title: Glossary
description: The terms of Kitsuform 1.x, each defined once and used with that meaning in every page.
---

| Term | Definition |
| --- | --- |
| Action | What a change does: `create`, `update` or `delete`. |
| Adapter | The module that reads, compares, writes and verifies one family. |
| Additive | The default mode of `members` and `shared_with`: who is not listed is left alone. |
| Blocked difference | A difference that will not be applied, with a code and a reason. |
| Bounds | The widest visibility that a group allows inside it, and the narrowest that its contents allow. |
| Change | One difference of one resource, with its values before and after and its risk. |
| Confirmation | The answer to the question of `apply`, or `--yes`. |
| Declared group | A group written under `groups` in the policy. Its subgroups are included. |
| Destructive | The risk of a change that loses something GitLab does not keep. It needs an authorization of its own. |
| Edition | Community (`CE`), Enterprise (`EE`) or `unknown`, as GitLab says of itself. |
| Exact | The mode of `members` and `shared_with` that also removes direct access not listed. |
| Family | One kind of resource, such as `protected_branches`. |
| Finding | A rule of `audit` that a project does not meet. |
| Instance | One GitLab, identified by its address. |
| Layer | One place of the policy that gives values: `defaults`, a type, a project, a group or a subgroup. |
| Outcome | How a change ended: `applied`, `failed` or `blocked`. |
| Placeholder | A random value stored in place of a secret until GitLab shows the right scope. |
| Plan | The changes, the blocked differences and what could not be read, for a selection. |
| Policy | The YAML file and what it imports. |
| Prerequisite | A change that has to be applied before another one. |
| Risk | `normal`, `sensitive` or `destructive`. |
| Saved plan | A plan in a JSON file, bound to a policy, an instance, a user, a version and a time. |
| Selector | `--group`, `--project` or `--type`, which narrow a run. |
| Sensitive | The risk of a change that opens access or removes a safeguard. |
| Skipped | A project left out because it is archived, pending deletion or not managed. |
| Target | The group or the project that a policy is compared with. |
| Tier | The plan that GitLab names, such as `free` or `premium`. Absent when it names none. |
| Type | A named set of settings, given to a project by the policy. |
| Unread | A target that could not be read, so that it was not compared. |
