---
title: How changes are applied
description: Confirmation, order, verification, protected rules, failures and saved plans.
---

*Available since 0.2.0.*

`apply` builds the same plan as `plan`, shows it and asks. The default answer is no. Without a
terminal to ask at, nothing is written unless you pass `--yes`. When you are asked, the plan is
written to standard error, where the question is, and the question names the instance.

`--yes` does not cover destructive changes. A group that has one is applied only with
`--allow-destructive`, or, when you are asked, after you type its path. Otherwise none of the
changes of that group is made.

## Order

For each declared group:

1. The group and then its subgroups, from the top down: settings, variables, webhooks, members
   and shares, and then a wider visibility, only when all of that was applied.
2. The projects.
3. Visibility that becomes narrower, from the bottom up.

A change that needs one of these to happen first is `blocked.prerequisite` when it does not.
Members and shares follow the same rule as other lists: additions and updates first, removals
only when all of them were applied. See [groups, members and sharing](members-and-sharing.md).

Projects are changed one after another. Just before writing each family of a project, Kitsuform
reads it and plans it again. A change that is no longer the same, or no longer needed, is not
written: it is `blocked` with `conflict.changed`, and the others go on. So is every change of a
group or project that no longer has the path it was planned with. A change that an earlier one
already made, such as a lock that GitLab copies to subgroups, is `applied`. If the family cannot be
read, its changes are `blocked` with the reason.

In each project:

1. The settings, in one request. A visibility that becomes wider waits until the end.
2. The default branch, in its own request.
3. Deploy keys that are added or given write access.
4. Protected branches.
5. Protected tags.
6. Labels.
7. CI/CD variables.
8. Webhooks.
9. Members.
10. Shared groups.
11. Push rules (0.5.0 for this and the next three).
12. Approval settings.
13. Approval rules.
14. Protected environments.
15. Write access taken from deploy keys, and keys that are removed.
16. A wider visibility, only when everything else in the project was applied. Otherwise it is
   reported as `blocked.prerequisite`.

An approval rule that names a branch which the same run protects waits for it.

Among protected branches, and among protected tags, rules are created and updated first. A rule
is removed only when every other change of that family in the project was applied and read back;
otherwise the removal is `blocked.prerequisite`.

When GitLab refuses the request with the settings, every setting in it fails with the same
message.

## Verification

After writing, Kitsuform reads the resource again and compares each value. GitLab answers
success to some things it does not do, such as enabling Service Desk on an instance without
incoming email. A value GitLab does not hold is reported as `failed` with `verify.mismatch`.

A write is sent again only when GitLab answers 429, which means it did not carry it out, up to
four attempts in all. Each waits the time GitLab asks for, but never more than 60 seconds. After a network error or a server error nobody knows whether the write
happened, so Kitsuform reads: if GitLab holds the wanted value, the change is `applied`, and
otherwise `failed`.

## Protected branches

A rule is changed in place through GraphQL, sending who may push, who may merge and force push
together. It is never removed and created again, so the branch is never left unprotected.
Deploy keys the rule already has are kept. If GraphQL is not available, the change is blocked.

The one `POST` that is not a write is the GraphQL query that finds the id of each rule. Only
`apply` sends it.

A new rule with one level per side is created with that level. Users, groups and several levels
are sent as a list of entries.

## Protected tags

GitLab cannot edit a protected tag rule. To change the rule `v*`, Kitsuform:

1. creates the temporary rule `v**`, which matches the same tags and lets no one create them;
2. deletes `v*`;
3. creates `v*` with the new level;
4. deletes `v**`.

A tag may be created when any rule that matches it allows it, so at no step can somebody
create a tag that neither the old rule nor the new one allows. Each step is read back before
the next one. When GitLab does not leave the new rule as asked, the message says what it holds
under the name, or that the tags are locked by the temporary rule.

The temporary name always has two or more stars in a row. The last `*` of the name becomes
`**`, and a name without a wildcard, such as `v1`, gets `**` at the end (`v1**`), which also
covers other tags starting with `v1` while it exists. When the temporary name is taken,
another `*` is added.

If it stops half way, no tag is ever open to more than the old rule or the new one allows, and
the next `plan` and `apply` finish the work. When GitLab does not say whether it removed the old
rule, the temporary one is left in place. A rule named in that form for a name of your policy, that lets
no one create and that your policy does not declare, is taken for a temporary rule of
Kitsuform, whoever made it: `plan` shows its removal as `sensitive`. To keep such a rule,
declare it. A rule in any other form, such as `v1*` beside `v1`, is never touched.

A temporary rule is removed only when the rule it stands for exists at the level you asked
for; otherwise it is reported as `blocked.prerequisite` and stays. It is left alone while that
rule cannot be replaced (`conflict.access-levels`), and when your policy no longer says that
the rule must be present.

## When something fails

One failure does not stop the run. Every planned change ends as `applied`, `failed` or
`blocked`. Nothing is rolled back: run `plan` again to see what is left, and `apply` to
continue.

## Saved plans

```bash
kitsuform plan --out plan.json --expires-in 30
kitsuform apply --plan plan.json
```

The file holds the version of Kitsuform, the address, the user of the token, a digest of the
policy, the selectors, each change with its values before and after, and each blocked
difference. A change of a protected branch or tag, an approval rule or a protected environment
also keeps the ids of the users and groups it names, and the fingerprints of its deploy keys, so
that a name given to someone else is noticed. It never holds the token or a [secret](../guides/secrets.md): a plan whose texts contain one
is not saved. The values and
messages come from the policy and from GitLab, and Kitsuform cannot know whether somebody wrote
another secret in them, such as in a description. On Linux and macOS only its owner can read the
file; Windows ignores that, so keep it in a folder only you can read. It follows
[`schema/plan.schema.json`](https://github.com/hector-ae21/kitsuform/blob/v1.3.0/schema/plan.schema.json). It is valid for 60 minutes unless
`--expires-in` says otherwise. A plan that could not read every project is not saved.

`apply --plan` checks all of that, reads GitLab again and plans again. If a change or a blocked
difference differs, nothing is applied and the exit code is 2. It still asks before writing. A
change saved without those ids is only accepted when it names no user or group.
