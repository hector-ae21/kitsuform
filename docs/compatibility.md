# Compatibility

| Requirement | Version |
| --- | --- |
| Node.js | 24 or newer |
| GitLab | Tried with GitLab Community Edition 19.7.0 |

Older versions of GitLab have not been tried. A setting that an instance does not return is
reported as blocked (`unavailable.setting`), not guessed.

## GitLab Premium

[Push rules, approvals and protected environments](approvals-and-environments.md), and users or
groups in protected branches and tags, need GitLab Premium. They were developed against the API
reference of GitLab 19.7 and tried on GitLab EE 19.7 without a license and against a local
stand-in for the Premium endpoints, not on Premium.

## The role of the token

Use a group access token with the `Maintainer` role. The `read_api` scope is enough to read;
`apply` needs `api`. Measured
with group tokens of the `read_api` scope: a Guest, Reporter or Developer token does not get the CI
settings, so everything under `ci` is reported as blocked, and a Guest gets even less. A
Maintainer token gets every setting of a project.

Changing the settings, members, shares or variables of a group needs the `Owner` role.

## Editions

On Community Edition, `merge.merged_results_pipelines` and `merge.merge_trains` are not
available, and neither are the webhooks of a group or anything listed under GitLab Premium. CI/CD variables of groups and projects,
with environment scopes, hidden variables included, work there.
