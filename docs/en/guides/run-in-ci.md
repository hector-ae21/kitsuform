---
title: Run in GitLab CI/CD
description: Plan in merge requests, apply on the default branch and keep each token where it is safe.
---

*The plan component is available since 0.4.0. The apply job needs 0.2.0 or
newer.*

Three jobs cover the usual needs: a plan in each merge request, an apply on the
default branch, and a [scheduled apply](correct-drift.md).

The component and the scheduled apply were run in real pipelines on a local
GitLab 19.7, with Kitsuform 0.4.0.

## Tokens

| Variable | Used by | Scope | Keep it |
| --- | --- | --- | --- |
| `KITSUFORM_TOKEN` of the plan | merge requests | `read_api` | masked |
| `KITSUFORM_TOKEN` of the apply | default branch, schedule | `api` | masked, protected, limited to one environment |
| `KITSUFORM_COMMENT_TOKEN` | merge requests, optional | `api` | masked, lowest role that may comment |

A job runs the code and the configuration of its branch. Whoever can push to a
merge request can change `.gitlab-ci.yml` and make the job print or send any
variable it receives.

- **Never give a token that writes to a job of a merge request.** Declare the
  token of the apply as a protected variable, so that only pipelines of protected
  branches receive it.
- **Do not expose the read token to forks.** A `read_api` token of a group reads
  all of it, including the values of its variables. Keep the setting that runs
  fork pipelines in the parent project off, and do not run them by hand without
  reading the changes.
- `KITSUFORM_COMMENT_TOKEN` can write, and merge request pipelines receive it.
  Give it only if you trust everybody who can push to the project, with a project
  access token of the Reporter role at most, which cannot change settings.

## Secrets of the policy

The secrets that the policy names with `value_from`, `url_from` and `token_from`
belong to the jobs that apply it, and only to them. **Declare them as protected variables. Never
make them available to merge request jobs**: whoever pushes to the branch can
print them. The plan of a merge request runs
without them, with `--allow-missing-values`, and says how many values it did not
compare. A webhook whose `url_from` variable is absent is not part of that plan: a
warning, in the job log and in the comment, names each one. Available since 1.1.0.

Whoever can change the policy that is applied can have any variable of the apply
job sent to GitLab as the value of a variable, to any address as the token of a
webhook, or used as the address of one. Protect the default branch and review its changes.

## Plan in merge requests

The component is
[`templates/plan.yml`](https://github.com/hector-ae21/kitsuform/blob/v1.3.1/templates/plan.yml).
It installs the package in a directory of its own, runs
`plan --allow-missing-values`, prints the counts and the warnings, keeps the JSON as
an artifact and fails when the exit code is 2 or higher. Pending changes, exit code 1,
do not fail it.

On GitLab.com, include it from the
[CI/CD catalog](https://gitlab.com/explore/catalog/hectorlazaroarrechea/kitsuform):

```yaml title=".gitlab-ci.yml" file="_examples/ci/plan-catalog.gitlab-ci.yml"
include:
  - component: gitlab.com/hectorlazaroarrechea/kitsuform/plan@1.3.1
    inputs:
      config: kitsuform.yml
```

The catalog of GitLab.com works only there. GitLab includes a component from a
project on the same instance, so on another instance copy the Kitsuform repository
there first. Then:

```yaml title=".gitlab-ci.yml" file="_examples/ci/plan-include.gitlab-ci.yml"
include:
  - component: $CI_SERVER_FQDN/<group>/kitsuform/plan@<version>
    inputs:
      config: kitsuform.yml
```

You can also include the file itself with `include: remote`, or copy the job.

| Input | Default | Meaning |
| --- | --- | --- |
| `stage` | `test` | Stage of the job. |
| `config` | `kitsuform.yml` | Policy file. |
| `version` | `1.3.1` | Version of the package. |
| `image` | Node 24, pinned by digest | Image of the job. |
| `args` | none | Further options of `plan`, separated by spaces. Quotes are not read. |

`npm install` gets no variable of the job other than `PATH`, `HOME` and those of a
proxy, of a registry and of a certificate authority (`NODE_EXTRA_CA_CERTS` and
npm's `cafile`). See
[private certificate authority](private-certificate-authority.md).

With `KITSUFORM_COMMENT_TOKEN` set, a merge request pipeline writes one comment
and updates it in later pipelines. It shows destructive changes first, then
sensitive ones, the warnings, the rest, and what is blocked or failed. When it does not fit, it
says how many lines are missing.

### The artifact

The artifact holds names and settings of the groups, so only members with the
Developer role or higher may download it. It is set to expire in one week, but
GitLab by default keeps the artifacts of the latest pipeline of each branch and of
the latest successful one. To have them expire, clear **Keep artifacts from most
recent successful jobs** in the CI/CD settings of the project.

**In a public project**, and in one whose pipelines anybody may see, do not plan
private groups: job logs and the comment are read by whoever reads the project.

## Apply on the default branch

```yaml title=".gitlab-ci.yml" file="_examples/ci/apply.gitlab-ci.yml"
kitsuform-apply:
  image: node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f
  environment: governance
  resource_group: governance
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH && $CI_PIPELINE_SOURCE == "push"
      when: manual
  script:
    - npm install --global --ignore-scripts @hector21/kitsuform@1.3.1
    - kitsuform apply --yes
```

Protect the environment `governance`, so that only those who may change the groups
can run the job, and limit the variable `KITSUFORM_TOKEN` of `api` scope to it.

### Apply with the container image

*Available since 1.2.0.* The job can run in the image of Kitsuform, so it installs
nothing. Clear the entry point of the image so that the job can run its script:

```yaml title=".gitlab-ci.yml"
kitsuform-apply:
  image:
    name: ghcr.io/hector-ae21/kitsuform:1.3.1
    entrypoint: [""]
  environment: governance
  resource_group: governance
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH && $CI_PIPELINE_SOURCE == "push"
      when: manual
  script:
    - kitsuform apply --yes
```

The environment and the token are protected as in the job above.
