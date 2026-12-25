# Changelog

All notable changes to this project are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the
project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - 2026-12-25

First version. It only reads.

### Added

- `plan` compares the settings of every project of the declared groups and their subgroups
  with a YAML policy, with defaults, types and per-project values.
- `audit` reports projects without a description, topics or type, or with too many topics.
- `config validate` checks the policy without contacting GitLab.
- `inspect instance` shows the version and edition of GitLab and the facts of the token.
- Text and JSON output, with published JSON schemas for the policy and the report.
