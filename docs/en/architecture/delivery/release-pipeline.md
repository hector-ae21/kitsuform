---
title: Release pipeline
description: How a version of Kitsuform goes from a pull request to npm.
---

## The package

![Component diagram from a pull request through the checks, the version tag and the release workflow to npm, the GitHub Release and the container registries](../../../_assets/diagrams/release-pipeline.svg)

[Open the PlantUML source](../../../_assets/diagrams/sources/release-pipeline.puml)

| Step | What it checks or does |
| --- | --- |
| Pull request | `npm run verify` on Node.js 24 and 26, and the coverage floor |
| Merge into `v1.x` | Checks the release metadata, creates the tag of the version if it is new, and starts the release |
| Validate | The tag, the version and the branch agree, the version was not published from another commit, and the generated files are current |
| Build | Compiles the package in a job that cannot publish |
| Executables | Builds and tries the executable of each system and processor on a runner of its own; all of them have to succeed before anything is published |
| Publish | Checks that the package is complete, and publishes to npm with a short-lived identity instead of a stored token |
| GitHub Release | Notes from the changelog, the JSON schemas, the executables and the checksums of these files |
| Container image | After npm, builds the image for `linux/amd64` and `linux/arm64` and pushes it to GitHub Container Registry and then to Docker Hub |

A merge that does not change the version finds its tag and its GitHub Release, and
publishes nothing. A tag without its GitHub Release starts the release again.

The workflows are [`.github/workflows/ci.yml`](https://github.com/hector-ae21/kitsuform/blob/v1.x/.github/workflows/ci.yml) and
[`.github/workflows/release.yml`](https://github.com/hector-ae21/kitsuform/blob/v1.x/.github/workflows/release.yml).

## Other checks

| Workflow | When | What |
| --- | --- | --- |
| [`.github/workflows/security.yml`](https://github.com/hector-ae21/kitsuform/blob/v1.x/.github/workflows/security.yml) | Pull requests and a schedule | New dependencies and static analysis |
| [`.github/workflows/compatibility.yml`](https://github.com/hector-ae21/kitsuform/blob/v1.x/.github/workflows/compatibility.yml) | Every month | Kitsuform against the newest and the oldest supported GitLab Community Edition |

## The documentation

The documentation lives in [`docs/`](https://github.com/hector-ae21/kitsuform/tree/HEAD/docs) of the
product repository, in English and Spanish. It is checked in every pull request and published at
<https://docs.harrechea.dev/kitsuform/>. The site shows the current version.
Its example policies are loaded with the package in every pull request.
