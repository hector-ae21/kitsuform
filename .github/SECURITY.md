# Security Policy

## Supported versions

The latest `1.x` version gets fixes, from the branch `v1.x`; `0.x` gets none. A security fix is
always a patch version. Each living major version has its own `vMAJOR.x` branch, and a missing
branch means that the major is no longer supported.

## Reporting a vulnerability

**Do not open a public issue for a security vulnerability.**

Use GitHub's private vulnerability reporting: open the **Security** tab of this
repository and select **Report a vulnerability**. Only the maintainer can see it.

Give the version of Kitsuform, the version and edition of GitLab, the steps to
reproduce it and the impact you expect. This is a one-person project, so please allow
reasonable time for a fix before you publish it.

## What counts

These are the promises that matter most. A way to break one is a vulnerability:

- Only `apply` changes GitLab. A command that only reads never sends anything but `GET`
  requests.
- The configuration file cannot choose where the token is sent.
- The token, and the secrets GitLab returns as such, never appear in any output or saved
  file. A secret that somebody wrote into a description or another text is part of that text.
- Text that comes from GitLab cannot change what the terminal shows.

GitLab itself, and a policy that asks for more access than it should, are out of scope.
