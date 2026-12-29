---
title: Configuration loading
description: How Kitsuform reads a policy and its imports, checks them against one shape and merges them into one value.
---

Every command that takes a policy loads it in this way, before it looks for a
token or contacts GitLab.

![Activity diagram that reads each file, looks for a token, parses and checks it, loads its imports, merges the files and checks the references](../../../_assets/diagrams/configuration-loading.svg)

[Open the PlantUML source](../../../_assets/diagrams/sources/configuration-loading.puml)

## Limits

| Limit | Value |
| --- | --- |
| Size of a file | 1 MB |
| Files read in one load | 100 |
| Where an import may be | In the directory of the entry file or below it, also when a link is followed |
| Documents in a file | One |

An import that leads back to a file being loaded is refused as a cycle. The same
file may be imported twice by different files.

## The token comes first

The raw text is searched for the known prefixes of GitLab tokens before it is
parsed. A match gives the line and never the text, and the file is not read any
further. The search does not find a secret of another kind. For those,
[`value_from`, `url_from` and `token_from`](secrets.md) take the name of a variable instead of
a value.

## All the problems at once

Problems are collected over all the files, each with its file and line where it has
one. For an unknown key, the closest known key is suggested. References between
keys, such as the type of a project, are only checked when the files have no other
problem, because they need the merged value.

## Merging

The files are merged in the order they are imported, and the importing file goes on
top. Maps are merged key by key. A list or a `null` replaces what was there. The
address in `host` is not merged: every file that gives one has to agree with the
address of the run.

## Evidence

- [`src/config/load.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/load.ts), [`src/config/validate.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/validate.ts), [`src/config/credential-scan.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/credential-scan.ts)
- [`config.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/config.test.ts): "an unknown key names its line and the closest key"
- [`config.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/config.test.ts): "imports merge first to last, with the importing file on top"
- [`config.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/config.test.ts): "imports cannot cycle, leave the directory or be missing"
- [`config.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/config.test.ts): "anything shaped like a token is refused and not repeated"
