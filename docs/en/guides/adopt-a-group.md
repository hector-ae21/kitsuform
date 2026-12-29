---
title: Adopt an existing group
description: Write a policy from what a group has now with init, then edit it step by step.
---

*Available since 0.3.0.*

```console
kitsuform init --group my-company --out kitsuform.yml
kitsuform plan
```

`init` writes a policy that asks for what GitLab holds now, so the plan is empty.

## How the file is built

- A value that at least two projects share, and more than half of them hold, goes
  to `defaults`.
- The rest goes to each project, with `null` where a project has no value for a
  default.
- Settings of the group and of its subgroups are written.
- Protected branches, protected tags and labels are written when the file can
  express them.
- Since 0.5.0, push rules, approvals and protected environments are written from
  a project that has them, except on Community Edition.

## What is never written

- Members and shared groups.
- CI/CD variables, webhooks and deploy keys, and anything else that may hold a
  secret.
- Texts and names that look like a secret: a GitLab token or session cookie, the
  token in use, a URL with a user part, and a URL with a credential in its query.

A name that looks like a
secret is not repeated anywhere. Characters that cannot be seen are written as `\uXXXX`. A project with such a path means that no `defaults` are written, so that it is not
managed. Archived projects and those marked for deletion are not listed.

What was left out is listed at the top of the file and on standard error.

Without `--out` the policy goes to standard output. With it, an existing file is
never overwritten.

## Edit in small steps

1. Commit the file as written.
2. Change one rule.
3. Run `kitsuform plan` and check that only that rule appears.
4. Apply, then continue.

To see which line of the file decides a value:

```console
kitsuform inspect config --project my-company/platform/api
```
