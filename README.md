# Kitsuform

Keep GitLab groups and projects the way a YAML file says.

You write the settings your projects should have. Kitsuform reads every project of your
groups and subgroups, compares it with that file and shows what differs. It is the sister
tool of [Octoform](https://github.com/hector-ae21/octoform), which does the same for GitHub.

Kitsuform makes four promises:

1. **A complete preview.** Every difference is listed, including what cannot be changed and
   what could not be read.
2. **It applies exactly what was reviewed.**
3. **It checks what it wrote.**
4. **A typo is an error.** An unknown key, value, type or project stops the run.

Only `apply` changes anything in GitLab, and it asks first. Every other command only reads.

## Quick start

You need Node.js 24 or newer.

```bash
npm install --global @hector21/kitsuform
```

Save this as `kitsuform.yml`, with the full path of your group instead of `my-company`:

```yaml
version: 1
groups:
  my-company:
    audit:
      require_description: true
    exclude: [sandbox/**]
    defaults:
      merge:
        method: ff
        pipelines_must_succeed: true
        delete_source_branch: true
      features:
        wiki: disabled
```

Set `KITSUFORM_TOKEN` (or `GITLAB_TOKEN`) to a token, then run:

```bash
kitsuform config validate
kitsuform plan
kitsuform audit
```

These three only read. When the plan is what you want, apply it:

```bash
kitsuform apply
```

`apply` shows the plan again and asks before it writes. It then reads back every value it
wrote. To review a plan now and apply exactly that one later:

```bash
kitsuform plan --out plan.json
kitsuform apply --plan plan.json
```

Besides settings, a policy can declare
[protected branches, protected tags and labels](docs/en/reference/protected-branches-and-tags.md),
[group settings, members and sharing](docs/en/reference/members-and-sharing.md), and
[CI/CD variables, webhooks and deploy keys](docs/en/guides/secrets.md), whose secrets stay out of the file
and out of every output.

With GitLab Premium, it can also declare
[push rules, approvals and protected environments](docs/en/guides/approvals-and-environments.md).

To run it from GitLab CI/CD, see [run in CI](docs/en/guides/run-in-ci.md).

To start from what a group has now instead of writing the file by hand:

```bash
kitsuform init --group my-company --out kitsuform.yml
```

For gitlab.com nothing else is needed. For another instance add
`--host https://gitlab.example.com`, or set `KITSUFORM_HOST`. In a GitLab CI job the
address is taken from `CI_SERVER_URL`.

## Install

Besides the npm package above, which needs Node.js 24 or newer, there are two ways to run
Kitsuform without Node.js.

### Executable

Each [release](https://github.com/hector-ae21/kitsuform/releases) has one archive for every
system (`linux`, `macos`, `windows`) and processor (`x64`, `arm64`), and a `SHA256SUMS`
file to check it against. Unpack it and put `kitsuform` in a folder of your `PATH`. The
Windows and macOS executables are not signed with a paid certificate, so the system may show
a warning. The Linux ones need glibc 2.28 or newer and `libstdc++` (GCC 5.1 or newer), as
Debian 10, Ubuntu 20.04 and later have; on Alpine, use the image. The executables ignore
`NODE_OPTIONS`; `NODE_EXTRA_CA_CERTS` works as with the npm package.

### Container image

```bash
docker run --rm -v "$PWD:/work" -e KITSUFORM_TOKEN ghcr.io/hector-ae21/kitsuform plan
```

The same image is on Docker Hub as `hectorarrechea/kitsuform`. It runs as user 1000. To let
`init --out` or `plan --out` write a file in your folder on Linux, add
`--user "$(id -u):$(id -g)"`.

In GitLab CI/CD, clear the entry point of the image so that the job can run its script:

```yaml
kitsuform-apply:
  image:
    name: ghcr.io/hector-ae21/kitsuform:1.3.1
    entrypoint: ['']
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH && $CI_PIPELINE_SOURCE == "push"
      when: manual
  script:
    - kitsuform apply --yes
```

Read [run in CI](docs/en/guides/run-in-ci.md) first, to keep the token that writes where it belongs.

## The token

Use a group access token with the `Maintainer` role. It covers the group and its
subgroups. Group settings, members and shares of groups need the `Owner` role. The `read_api` scope is enough for every command that reads; `apply` needs the
`api` scope, and refuses to start without it. With a lower role GitLab does not return every setting: those
under `ci` are reported as blocked, and more of them for a Guest. A setting GitLab does not
return is never reported as unchanged.

Do not write the token in the policy file or on the command line. Kitsuform reads it only
from the environment and never prints it.

## Documentation

The documentation is published at <https://docs.harrechea.dev/kitsuform/>.

- [Commands](docs/en/reference/commands.md), [exit codes](docs/en/reference/exit-codes.md) and
  [JSON output](docs/en/reference/json-output.md)
- [The policy file](docs/en/reference/policy-file.md)
- [Groups, members and sharing](docs/en/reference/members-and-sharing.md)
- [Variables, webhooks and deploy keys](docs/en/guides/secrets.md)
- [Run in GitLab CI/CD](docs/en/guides/run-in-ci.md)
- [Threat model](docs/en/security/threat-model.md)
- [How changes are applied](docs/en/reference/apply-behavior.md)
- [Compatibility and what stays the same in 1.x](docs/en/releases/compatibility.md)
- [Changelog](CHANGELOG.md)
- [Contributing](CONTRIBUTING.md)

Kitsuform is an independent project. It is not affiliated with or endorsed by GitLab.

## Support

If this project is useful to you, you can support its maintenance on [Ko-fi](https://ko-fi.com/hectorae21).

## License

[MIT](LICENSE)
