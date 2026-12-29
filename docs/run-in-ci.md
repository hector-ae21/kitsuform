# Run in GitLab CI/CD

Three jobs cover the usual needs: a plan in each merge request, an apply on the default branch,
and a scheduled apply that puts back what somebody changed by hand.

## Tokens

| Variable | Used by | Scope | Keep it |
| --- | --- | --- | --- |
| `KITSUFORM_TOKEN` of the plan | merge requests | `read_api` | masked |
| `KITSUFORM_TOKEN` of the apply | default branch, schedule | `api` | masked, protected, limited to one environment |
| `KITSUFORM_COMMENT_TOKEN` | merge requests, optional | `api` | masked, lowest role that may comment |

A job runs the code and the configuration of its branch. Whoever can push to a merge request
can change `.gitlab-ci.yml` and make the job print or send any variable it receives.

- **Never give a token that writes to a job of a merge request.** Declare the token of the apply
  as a protected variable, so that only pipelines of protected branches receive it.
- **Do not expose the read token to forks.** A `read_api` token of a group reads all of it,
  including the values of its variables. Keep the setting that runs fork pipelines in the parent
  project off, and do not run them by hand without reading the changes.
- `KITSUFORM_COMMENT_TOKEN` can write, and merge request pipelines receive it. Give it only if
  you trust everybody who can push to the project, with a project access token of the Reporter
  role at most, which cannot change settings.

## Secrets of the policy

The secrets that the policy names with `value_from`, `url_from` and `token_from` belong to the jobs
that apply it, and only to them. **Declare them as protected variables. Never make them available to
merge request jobs**: whoever pushes to the branch can print them. The plan of a merge request runs
without them, with `--allow-missing-values`, and says how many values it did not compare. A webhook
whose `url_from` variable is absent is not part of that plan: a warning, in the job log and in the
comment, names each one.

Whoever can change the policy that is applied can have any variable of the apply job sent to
GitLab as the value of a variable, to any address as the token of a webhook, or used as the
address of one. Protect the default branch and review its changes.

## Plan in merge requests

[`templates/plan.yml`](../templates/plan.yml) is a CI/CD component. It installs the package in a
directory of its own, runs `plan --allow-missing-values`, prints the counts and the warnings, keeps
the JSON as an artifact, and fails when the exit code is 2 or higher (wrong policy, refused token,
blocked or unread, GitLab failed). Pending changes, exit code 1, do not fail it. `npm install` gets
no variable of the job other than `PATH`, `HOME` and those of a proxy, of a registry and of a
certificate authority (`NODE_EXTRA_CA_CERTS` and npm's `cafile`).

The artifact holds names and settings of the groups, so only members with the Developer role or
higher may download it. It is set to expire in one week, but GitLab by default keeps the
artifacts of the latest pipeline of each branch and of the latest successful one, whatever
`expire_in` says. To have them expire, clear **Keep artifacts from most recent successful jobs**
in the CI/CD settings of the project.

**In a public project**, and in one whose pipelines anybody may see, do not plan private groups:
job logs and the comment are read by whoever reads the project.

GitLab includes a component from a project on the same instance, so copy this repository there
first. Then:

```yaml
include:
  - component: $CI_SERVER_FQDN/<group>/kitsuform/plan@<version>
    inputs:
      config: kitsuform.yml
```

or include the file itself with `include: remote`, or copy the job.

| Input | Default | Meaning |
| --- | --- | --- |
| `stage` | `test` | Stage of the job. |
| `config` | `kitsuform.yml` | Policy file. |
| `version` | `1.2.0` | Version of the package. |
| `image` | Node 24, pinned by digest | Image of the job. |
| `args` | none | Further options of `plan`, separated by spaces. Quotes are not read. |

With `KITSUFORM_COMMENT_TOKEN` set, a merge request pipeline writes one comment and updates it in
later pipelines. It shows destructive changes first, then sensitive ones, the rest, and what is
blocked or failed. When it does not fit, it says how many lines are missing.

## A private certificate authority

Node.js does not use the certificates of the system, so an instance or a registry with its own
certificate authority needs `NODE_EXTRA_CA_CERTS`, the path of a PEM file. GitLab gives the one
of the instance in `CI_SERVER_TLS_CA_FILE` when the runner is configured with it:

```yaml
kitsuform-plan:
  variables:
    NODE_EXTRA_CA_CERTS: $CI_SERVER_TLS_CA_FILE
```

Set the same variable in the apply jobs. Do not turn the verification of certificates off.

## Apply on the default branch

```yaml
kitsuform-apply:
  image: node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f
  environment: governance
  resource_group: governance
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH && $CI_PIPELINE_SOURCE == "push"
      when: manual
  script:
    - npm install --global --ignore-scripts @hector21/kitsuform@1.2.0
    - kitsuform apply --yes
```

Protect the environment `governance`, so that only those who may change the groups can run the
job, and limit the variable `KITSUFORM_TOKEN` of `api` scope to it.

## Apply on a schedule

A pipeline schedule on the default branch keeps the groups as the policy says, whoever changes
them:

```yaml
kitsuform-enforce:
  image: node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f
  environment: governance
  resource_group: governance
  rules:
    - if: $CI_PIPELINE_SOURCE == "schedule"
  script:
    - npm install --global --ignore-scripts @hector21/kitsuform@1.2.0
    - kitsuform apply --yes
```

Without `--allow-destructive`, a group that has any destructive change is not touched at all,
and the job fails with exit code 4. That includes a variable whose value somebody changed.
Add the flag only if the schedule is meant to put such things back.
