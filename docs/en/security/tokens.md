---
title: Tokens
description: Roles and scopes a Kitsuform token needs, and which job may receive which token.
---

Use a group access token with the `Maintainer` role. The `read_api` scope is
enough for every command that reads; `apply` needs `api` and refuses to start
without it.

## Roles

Measured with group tokens of the `read_api` scope on GitLab 19.7:

- A Guest, Reporter or Developer token does not get the CI settings, so everything
  under `ci` is reported as blocked. A Guest gets even less.
- A Maintainer token gets every setting of a project.

Changing the settings, members, shares or variables of a group needs the `Owner`
role.

A setting GitLab does not return is never reported as unchanged.

## Where the token lives

Kitsuform reads it only from `KITSUFORM_TOKEN`, or else `GITLAB_TOKEN`, and never
prints it. Do not write it in the policy file or on the command line.

A `read_api` token of a group reads all of it, including the values of its
variables. Protect it like a secret.

The [CI guide](../guides/run-in-ci.md#tokens) says which job may receive which
token.
