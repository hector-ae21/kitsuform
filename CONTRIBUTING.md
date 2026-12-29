# Contributing to Kitsuform

Thanks for taking the time to contribute.

## The one rule about the code

Kitsuform must never know about one company, platform or language. If a change needs an
`if` for one of them, the configuration is missing a way to say it: fix that instead.

## Setting up

You need Node.js 24 or newer.

```bash
git clone https://github.com/hector-ae21/kitsuform.git
cd kitsuform
npm install
npm run build      # compiles src/ to dist/
npm run verify     # everything a pull request has to pass
npm run coverage   # the tests, with their coverage against the floor
npm run generate   # refreshes the JSON schemas and the tables of the documentation
```

`npm run verify` never changes a tracked file. Pull requests run it on Node.js 24 and 26.

## Code

- The only comments are TSDoc on declarations, saying what the caller can rely on.
- Shared types live in `src/types/`.
- `src/config/shape.ts` is the only list of configuration keys. The loader, the JSON
  schema and the documentation come from it.
- Only `src/gitlab/client.ts` talks to GitLab. Reading and writing are separate there.
- Tests live in `test/` and use a local server that behaves like GitLab. What was
  learned from a real GitLab goes in the test that depends on it.

## Making a change

1. Branch as `type/short-description`: `feat/`, `fix/`, `docs/`, `refactor/`, `test/`,
   `chore/` or `ci/`.
2. Commit with [Conventional Commits](https://www.conventionalcommits.org).
3. Add or update tests and documentation in the same pull request.
4. Update [CHANGELOG.md](CHANGELOG.md) under `[Unreleased]` if a user can see the change.
5. Open the pull request against `v1.x`, the default branch. While a version made of
   several changes is being prepared, a `release/X.Y.Z` branch collects them. Merging a
   new version into `v1.x` tags it and publishes it.
6. A change keeps [what stays the same in 1.x](docs/en/releases/compatibility.md#what-stays-the-same-in-1x).
   After an addition, record it with `UPDATE_CONTRACT=1 npm run test:unit` when a later
   version has to keep it.

## Releasing

A version that reaches `v1.x` is tagged, and `.github/workflows/release.yml` publishes it to npm
with [trusted publishing](https://docs.npmjs.com/trusted-publishers), so no npm token is stored.
The package on npmjs.com needs a trusted publisher for GitHub Actions with these values:

| Field | Value |
| --- | --- |
| Organization or user | `hector-ae21` |
| Repository | `kitsuform` |
| Workflow filename | `release.yml` |
| Environment name | `npm` |

The same run builds a single executable for each platform, with the Node.js version written in
`scripts/executable-node-version` (`scripts/executable-node-version-linux` for the Linux ones),
and attaches them to the GitHub release. Nothing is published when one of them fails. It then builds the container image and pushes it to GitHub Container
Registry and to Docker Hub, which needs the repository secret `DOCKERHUB_TOKEN`.

To try the executable of your own system, use its version of Node.js, from nodejs.org, and run
`npm run build:executable` and `npm run test:executable`; on Linux,
`node scripts/verify-linux.mjs` also runs it, with Docker, on distributions that have no added
library. To try the image, run
`npm run build`, `docker build -t kitsuform .` and `node scripts/verify-image.mjs kitsuform`.

## Security

See [SECURITY.md](.github/SECURITY.md). Please do not open a public issue for a
vulnerability.

By taking part you accept the [Code of Conduct](CODE_OF_CONDUCT.md).
