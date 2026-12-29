---
title: Architecture
description: Navigate the requirements, software structure, behavior, trust, delivery and verification views of Kitsuform 1.x.
nav: Architecture overview
---

These views explain how Kitsuform `1.x` turns a YAML policy into a reviewed plan,
and a confirmed plan into changes of GitLab that are read back. They describe
version `1.0.0` and were written from its code and its tests.

Every diagram is drawn from a versioned PlantUML source. The site serves static
SVG files, and sends nothing to an external diagram service.

## Where to start

| If you want to | Read |
| --- | --- |
| Decide whether Kitsuform fits | [Vision](requirements/vision.md), then [risks and limits](verification/risks-and-limits.md) |
| Know what a command promises | [Use-case specifications](requirements/use-cases/index.md) |
| Review its security | [Trust and data flow](trust/trust-and-data-flow.md), [secrets](behavior/secrets.md) and the [security requirements](requirements/supplementary-specification.md#security) |
| Change the code, or use the library | [Runtime components](software/runtime-components.md), [use-case realizations](software/use-case-realizations.md) and the [decisions](decisions/index.md) |
| Check a claim | [Traceability matrix](verification/traceability-matrix.md) |

## Requirements

| Page | Purpose |
| --- | --- |
| [Requirements overview](requirements/index.md) | List the requirements pages and an order to read them in. |
| [Vision](requirements/vision.md) | State the problem, the features, what is left out and the constraints. |
| [Stakeholders](requirements/stakeholders.md) | Relate each interested person to the requirement that answers them. |
| [Glossary](requirements/glossary.md) | Define each term once. |
| [Operator context](requirements/operator-context.md) | Place every use case on one state model. |
| [System context](requirements/system-context.md) | Show who uses Kitsuform and what it talks to. |
| [Actors and use cases](requirements/actors-and-use-cases.md) | Define each role and the goals it has. |
| [Use-case specifications](requirements/use-cases/index.md) | Specify each use case as a conversation. |
| [Supplementary specification](requirements/supplementary-specification.md) | List the rules that hold in every use case, with their evidence. |

## Software structure

| Page | Purpose |
| --- | --- |
| [Container view](software/container-view.md) | Locate the process, its inputs, its outputs and GitLab. |
| [Runtime components](software/runtime-components.md) | Explain what each folder of the code is responsible for. |
| [Domain model](software/domain-model.md) | Define the policy, the target, the change and the outcome. |
| [Deployment view](software/deployment-view.md) | Place the process, the files and the credentials on machines. |
| [Use-case realizations](software/use-case-realizations.md) | Show which modules carry out the main use cases. |

## Behavior

| Page | Purpose |
| --- | --- |
| [Configuration loading](behavior/configuration-loading.md) | Follow a policy from its files to one checked value. |
| [Policy resolution](behavior/policy-resolution.md) | Combine defaults, types and projects. |
| [Project and group selection](behavior/target-selection.md) | Decide which groups and projects a run is about. |
| [Plan and apply](behavior/plan-and-apply.md) | Follow a change from the comparison to the outcome. |
| [Secrets](behavior/secrets.md) | Follow a value from the environment to GitLab. |
| [Instance, edition and plan detection](behavior/instance-detection.md) | Explain what Kitsuform concludes from what GitLab says of itself. |
| [State models](behavior/state-models.md) | Follow a change and a saved plan through their states. |

## Trust and delivery

| Page | Purpose |
| --- | --- |
| [Trust and data flow](trust/trust-and-data-flow.md) | Say what is trusted, and what crosses each boundary. |
| [Running in CI](delivery/running-in-ci.md) | Separate the plan of a merge request from the apply. |
| [Release pipeline](delivery/release-pipeline.md) | Follow a version from a pull request to npm. |

## Decisions and verification

| Page | Purpose |
| --- | --- |
| [Architecture decisions](decisions/index.md) | Record what was decided, what follows from it and the evidence. |
| [Traceability matrix](verification/traceability-matrix.md) | Connect each use case and requirement to code and tests. |
| [Risks and limits](verification/risks-and-limits.md) | Name what can still surprise a careful operator. |

## Properties that hold everywhere

- Only `apply` changes GitLab. Every other command sends `GET` requests only.
- What the policy does not declare is not managed.
- Every difference is either a change or a blocked difference with a reason.
- A change is `applied` only when GitLab is seen to hold it. One exception is
  what GitLab never shows: a hidden value and the token of a webhook.
- The token and the values of the secrets are removed from every output.
