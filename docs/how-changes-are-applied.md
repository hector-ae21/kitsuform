# How changes are applied

`apply` builds the same plan as `plan`, shows it and asks. The default answer is no. Without a
terminal to ask at, nothing is written unless you pass `--yes`.

`--yes` does not cover destructive changes. A group that has one is applied only with
`--allow-destructive`, or, when you are asked, after you type its path. Otherwise none of the
changes of that group is made.

## Order

Projects are changed one after another. In each project:

1. The settings, in one request. A visibility that becomes wider waits until the end.
2. The default branch, in its own request.
3. Protected branches.
4. Protected tags.
5. Labels.
6. A wider visibility, only when everything else in the project was applied. Otherwise it is
   reported as `blocked.prerequisite`.

When GitLab refuses the request with the settings, every setting in it fails with the same
message.

## Verification

After writing, Kitsuform reads the resource again and compares each value. GitLab answers
success to some things it does not do, such as enabling Service Desk on an instance without
incoming email. A value GitLab does not hold is reported as `failed` with `verify.mismatch`.

No write is sent twice. After a network error or a server error nobody knows whether the write
happened, so Kitsuform reads: if GitLab holds the wanted value, the change is `applied`, and
otherwise `failed`.

## Protected branches

A rule is changed in place through GraphQL, sending who may push, who may merge and force push
together. It is never removed and created again, so the branch is never left unprotected.
Deploy keys the rule already has are kept. If GraphQL is not available, the change is blocked.

The one `POST` that is not a write is the GraphQL query that finds the id of each rule. Only
`apply` sends it.

## Protected tags

GitLab cannot edit a protected tag rule. To change the rule `v*`, Kitsuform:

1. creates the temporary rule `v**`, which matches the same tags and lets no one create them;
2. deletes `v*`;
3. creates `v*` with the new level;
4. deletes `v**`.

A tag may be created when any rule that matches it allows it, so at no step can somebody
create a tag that neither the old rule nor the new one allows. Each step is read back before
the next one.

The temporary name always has two or more stars in a row. The last `*` of the name becomes
`**`, and a name without a wildcard, such as `v1`, gets `**` at the end (`v1**`), which also
covers other tags starting with `v1` while it exists. When the temporary name is taken,
another `*` is added.

If it stops half way, what is left is stricter than what you asked for, and the next `plan`
and `apply` finish the work. A rule named in that form for a name of your policy, that lets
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
policy, the selectors and each change with its values before and after. It holds no token and
no secret, is readable only by its owner and follows
[`schema/plan.schema.json`](../schema/plan.schema.json). It is valid for 60 minutes unless
`--expires-in` says otherwise. A plan that could not read every project is not saved.

`apply --plan` checks all of that, reads GitLab again and plans again. If anything differs,
nothing is applied and the exit code is 2. It still asks before writing.
