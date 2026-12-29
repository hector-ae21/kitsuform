---
title: Keep GitLab groups and projects the way a YAML file says
description: Plan and apply governance for GitLab. Review every difference, apply exactly what you reviewed and read it back.
nav: Home
hero:
  eyebrow: Declarative GitLab governance · Kitsuform 1.x
  title: See every difference
  highlight: before anything changes
  lead: Kitsuform reads the groups and projects of GitLab, compares them with a YAML file and shows what differs. It changes only what you approve, and reads back what it wrote.
actions:
  - label: Get started
    page: getting-started/index
    primary: true
  - label: Browse examples
    page: examples/index
    primary: false
facts:
  - value: MIT
    label: Open source license
  - value: Node.js 24+
    label: Runs from npm
  - value: GitLab 18.0+
    label: Oldest supported version
  - value: 1.x
    label: Documented line, with its stable contract
---

kitsuform plan

```text
my-company
  my-company/api
    features.wiki: "enabled" -> "disabled"
    merge.method: "merge" -> "ff"
  my-company/web
    general.visibility: "private" -> "internal"  [sensitive]
  3 changes, 0 blocked, 0 not read, 0 skipped, 0 excluded; 2 projects compared.
```

Kitsuform 1.x has a [stable contract](releases/compatibility.md).

## Three steps

### Write what you manage

*01 · Declare*

A setting that the file does not write is not managed. Kitsuform does not look
at it.

### Read the differences

*02 · Plan*

`plan` lists every change, what cannot be changed and what could not be read.

### Confirm and verify

*03 · Apply*

`apply` shows the plan, asks, writes and reads back every value.

## The smallest policy

```yaml title="kitsuform.yml"
version: 1
groups:
  my-company:
    defaults:
      features:
        wiki: disabled
```

This manages one setting in every project of the group `my-company` and of its
subgroups. Replace the name with the full path of your group. Then run:

```console
kitsuform plan
```

`plan` only reads.

[Follow the first steps](getting-started/index.md)

## Safety

### A complete preview

Every difference is listed, including what cannot be changed and what could not
be read.

### Exactly what was reviewed

What changed in GitLab since the plan was shown is not written. Destructive
changes need one more confirmation.

### A typo is an error

An unknown key, value, type or project stops the run.

Only `apply` changes anything in GitLab, and it asks first. See the
[security overview](security/index.md).

## Find your way

<!-- cards two -->

- **[Guides](guides/index.md)**

  <a id="guides"></a>
  Adopt a group, manage secrets and run in CI.

  [Open the guides](guides/index.md)

- **[Reference](reference/index.md)**

  <a id="reference"></a>
  Every command, key, exit code and diagnostic code.

  [Open the reference](reference/index.md)

- **[Architecture](architecture/index.md)**

  <a id="architecture"></a>
  Requirements, structure, behavior, trust and delivery, with diagrams.

  [Open the architecture](architecture/index.md)

- **[Releases](releases/index.md)**

  <a id="releases"></a>
  What each version brings and what stays the same in 1.x.

  [Open the releases](releases/index.md)

<!-- /cards -->

## GitHub or GitLab?

Which one do you need? Kitsuform and Octoform are two separate tools with the
same approach, and their policy files are not interchangeable.

<!-- cards two -->

- **[GitLab](getting-started/index.md)**

  <a id="gitlab"></a>
  Kitsuform, documented here.

  [Get started with Kitsuform](getting-started/index.md)

- **[GitHub](https://docs.harrechea.dev/octoform/)**

  <a id="github"></a>
  Octoform has a site of its own.

  [Open the Octoform documentation](https://docs.harrechea.dev/octoform/)

<!-- /cards -->
