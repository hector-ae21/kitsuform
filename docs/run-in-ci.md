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

The secrets that the policy names with `value_from` and `token_from` must be in the environment
of the jobs that plan or apply them. Whoever can change the policy that is applied can have any
variable of that job written to GitLab, so protect the default branch and review its changes.

## Plan in merge requests

[`templates/plan.yml`](../templates/plan.yml) is a CI/CD component. It installs the package in a
directory of its own, runs `plan`, keeps the JSON as an artifact for one week, and fails when the
exit code is 2 or higher (wrong policy, refused token, blocked or unread, GitLab failed). Pending
changes, exit code 1, do not fail it.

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
| `version` | `0.4.0` | Version of the package. |
| `image` | Node 24, pinned by digest | Image of the job. |
| `args` | none | Further options of `plan`, separated by spaces. Quotes are not read. |

With `KITSUFORM_COMMENT_TOKEN` set, a merge request pipeline writes one comment with the changes
and updates it in later pipelines.

## Apply on the default branch

```yaml
kitsuform-apply:
  image: node:24-alpine
  environment: governance
  resource_group: governance
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH && $CI_PIPELINE_SOURCE == "push"
      when: manual
  script:
    - npm install --global --ignore-scripts @hector21/kitsuform@0.4.0
    - kitsuform apply --yes
```

Protect the environment `governance`, so that only those who may change the groups can run the
job, and limit the variable `KITSUFORM_TOKEN` of `api` scope to it.

## Apply on a schedule

A pipeline schedule on the default branch keeps the groups as the policy says, whoever changes
them:

```yaml
kitsuform-enforce:
  image: node:24-alpine
  environment: governance
  resource_group: governance
  rules:
    - if: $CI_PIPELINE_SOURCE == "schedule"
  script:
    - npm install --global --ignore-scripts @hector21/kitsuform@0.4.0
    - kitsuform apply --yes
```

Without `--allow-destructive`, a group that has any destructive change is not touched at all,
and the job fails with exit code 4. That includes a variable whose value somebody changed.
Add the flag only if the schedule is meant to put such things back.
