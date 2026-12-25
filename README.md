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

**Version 0.1.0 only reads.** It never changes anything in GitLab. The second and third
promises come with `apply`, in a later version.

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

For gitlab.com nothing else is needed. For another instance add
`--host https://gitlab.example.com`, or set `KITSUFORM_HOST`. In a GitLab CI job the
address is taken from `CI_SERVER_URL`.

## The token

Use a project or group access token with the `read_api` scope, which is all this version
needs. A group token covers the group and its subgroups. The role of the token decides
which settings GitLab returns: a setting it does not return is reported as blocked, never
as unchanged.

Do not write the token in the policy file or on the command line. Kitsuform reads it only
from the environment and never prints it.

## Documentation

- [Commands, exit codes and JSON output](docs/commands.md)
- [The policy file](docs/configuration.md)
- [Compatibility](docs/compatibility.md)
- [Changelog](CHANGELOG.md)
- [Contributing](CONTRIBUTING.md)

Kitsuform is an independent project. It is not affiliated with or endorsed by GitLab.

## License

[MIT](LICENSE)
