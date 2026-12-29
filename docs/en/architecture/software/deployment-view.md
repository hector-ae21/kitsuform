---
title: Deployment view
description: Where Kitsuform runs, what has to be on that machine and which connections it opens.
---

![Deployment diagram with a workstation and a CI/CD runner that get Kitsuform from the npm registry, the GitHub releases or a container registry and reach one GitLab instance over HTTPS](../../../_assets/diagrams/deployment-view.svg)

[Open the PlantUML source](../../../_assets/diagrams/sources/deployment-view.puml)

## Nodes

| Node | What it holds | For how long |
| --- | --- | --- |
| Workstation | Kitsuform as the npm package on Node.js 24 or newer, as an executable or as the container image; the policy, a saved plan and the token in the environment | As long as its owner keeps them |
| CI/CD runner | An image with Node.js 24 or the image of Kitsuform, the checked-out policy, masked variables and an artifact | The job. The artifact of the component lasts a week. |
| GitLab instance | The groups and projects | Always |
| npm registry | The published package | Contacted only to install it |
| GitHub releases | The executables and their checksums | Contacted only to install them |
| GitHub Container Registry and Docker Hub | The container image | Contacted only to pull it |

There is nothing to deploy as a service, and no port is opened.

## Connections

| Connection | Direction | Protection |
| --- | --- | --- |
| Machine to GitLab | Outgoing | HTTPS. HTTP is accepted only for the local machine. |
| Machine to npm | Outgoing, on install | That of npm. The package is published with provenance. |
| Machine to GitHub releases | Outgoing, on install | HTTPS. `SHA256SUMS` checks each archive. |
| Machine to a container registry | Outgoing, on pull | That of the registry |

A run needs one address and its path prefix. Redirects are not followed, so a proxy
that answers with one ends the run. For a private certificate authority, see the
[guide](../../guides/private-certificate-authority.md).

## Files that need care

| File | Why |
| --- | --- |
| Saved plan | Holds names and settings of private projects. It is created with mode `0600`, which Windows ignores. |
| Plan artifact of a job | The same content, visible to who can download it |
| Policy | Holds no secret, but decides where secrets go |

Evidence: [`src/plan/saved.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/saved.ts), [`src/gitlab/address.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/gitlab/address.ts), [`templates/plan.yml`](https://github.com/hector-ae21/kitsuform/blob/v1.x/templates/plan.yml).
