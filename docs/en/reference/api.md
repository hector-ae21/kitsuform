---
title: Library API
description: Every function, class and type that the Kitsuform package exports to load a policy and plan from your own program.
---

The package `@hector21/kitsuform` is also a library. It loads a policy and plans.
It exports no function that changes GitLab.

```console
npm install @hector21/kitsuform@1.3.1
```

It needs Node.js 24 or newer and is an ES module: use `import`. `require()`
fails with `ERR_PACKAGE_PATH_NOT_EXPORTED`. The type declarations are included.

```js
import { GitLabError, KitsuformError, loadConfig, planGroups } from '@hector21/kitsuform';
```

Those four are the only values it exports. Everything else on this page is a type.

## Examples

Both use this policy:

```yaml
version: 1
groups:
  my-company:
    defaults:
      features:
        wiki: disabled
      merge:
        method: ff
```

### Load a policy

This reads files only. It needs no token.

```js title="load.mjs"
import { KitsuformError, loadConfig } from '@hector21/kitsuform';

try {
  const config = loadConfig('kitsuform.yml');
  console.log(config.version, config.hosts, config.sources.map(({ file }) => file));
} catch (error) {
  if (!(error instanceof KitsuformError)) throw error;
  console.error(`${error.code}: ${error.message}`);
  process.exitCode = error.exitCode;
}
```

It prints the version, the `host` statements and the files that were read:

```text
1 [] [ 'kitsuform.yml' ]
```

### Plan

This takes the address and the token from the environment, as the command line
does, and only reads.

```js title="plan.mjs"
import { loadConfig, planGroups } from '@hector21/kitsuform';

const { host, groups, notes } = await planGroups({ config: loadConfig('kitsuform.yml') });
console.log(host);
for (const { group, exitCode, result, error } of groups) {
  console.log(group, 'exit', exitCode, error?.code ?? '');
  for (const { path, key, from, to, risk } of result?.changes ?? []) {
    console.log(`  ${path} ${key}: ${JSON.stringify(from)} -> ${JSON.stringify(to)} [${risk}]`);
  }
}
for (const note of notes) console.error(note);
```

With two projects, `api` and `web`, the output is:

```text
https://gitlab.example.com
my-company exit 1 
  my-company/api features.wiki: "enabled" -> "disabled" [normal]
  my-company/api merge.method: "merge" -> "ff" [normal]
  my-company/web features.wiki: "enabled" -> "disabled" [normal]
```

## Functions

### loadConfig

```ts
function loadConfig(path: string): Config;
```

Reads a policy file and everything it imports, and checks them. It is
synchronous, contacts nothing and reads no environment variable.

| Item | Description |
| --- | --- |
| `path` | The entry file. A relative path starts at the current directory. |
| Returns | A [`Config`](#configuration) to pass to `planGroups`. |
| Throws | `KitsuformError` with `config.unreadable` when the entry file cannot be read, `config.invalid` with every problem of every file, or `usage.invalid-host` when a `host` key is not an accepted address. |

### planGroups

```ts
function planGroups(options: RunOptions): Promise<GroupPlans>;
```

Compares every selected group and project with the policy. It only reads. The
token and the values that the policy reads from the environment are removed from
what it returns. It prints nothing.

| Item | Description |
| --- | --- |
| `options` | [`RunOptions`](#options). |
| Returns | [`GroupPlans`](#what-planning-returns). |
| Throws | `KitsuformError` or `GitLabError`, when nothing can be compared. |

It throws in these cases:

| Error | When |
| --- | --- |
| `KitsuformError` `usage.invalid-value` | `concurrency` is not a whole number from 1 to 16. Since 1.1.1. |
| `KitsuformError` `auth.missing`, `auth.malformed` | There is no token, or it cannot be one. |
| `KitsuformError` `auth.inactive`, `auth.scope` | The token is revoked or inactive, or cannot read. |
| `KitsuformError` `usage.invalid-host`, `config.host-mismatch` | The address is not accepted, or is not the one in the policy. |
| `KitsuformError` `usage.unknown-group`, `usage.unknown-type`, `usage.unknown-project` | A selector names something that is not there. |
| `GitLabError` | GitLab rejects the token, cannot be reached or answers something unexpected while the connection is opened. |

A failure of one group does not throw: that group has `error` in place of
`result`. A project that cannot be read is in `result.errors`.

The messages are the ones of the command line, so some name its options, such as
`--host`.

## Errors

Both extend `Error`, with `name` set to the name of the class. Their messages hold
no secret.

### KitsuformError

A failure that Kitsuform finds. Use `code`, one of the
[codes](codes.md), and `exitCode`, the [exit code](exit-codes.md) the command line
would give. `exitCode` is `2` when the constructor gets none.

```ts
class KitsuformError extends Error {
  constructor(message: string, code: string, exitCode?: ExitCode);
  readonly code: string;
  readonly exitCode: ExitCode;
}
```

### GitLabError

A request that GitLab did not answer as asked. `path` is below the API, without
its query, and `status` is the HTTP status when there was an answer. It has no
`code` and no `exitCode`. Where a result reports it, its code is
`gitlab.` followed by `kind`.

```ts
class GitLabError extends Error {
  constructor(kind: GitLabErrorKind, path: string, message: string, status?: number);
  readonly kind: GitLabErrorKind;
  readonly path: string;
  readonly status?: number;
}

type GitLabErrorKind =
  | 'auth' | 'forbidden' | 'not-found' | 'rate-limit'
  | 'unavailable' | 'invalid' | 'moved' | 'protocol';
```

## Types

### Options

```ts
interface RunOptions extends Connection, Selectors {
  readonly config: Config;
}

interface Connection {
  readonly host?: string;
  readonly token?: string;
  readonly concurrency?: number;
  readonly env?: Readonly<Record<string, string | undefined>>;
}

interface Selectors {
  readonly groups?: readonly string[];
  readonly project?: string;
  readonly type?: string;
  readonly rotateSecrets?: boolean;
  readonly allowMissingValues?: boolean;
}
```

| Option | Meaning |
| --- | --- |
| `config` | What `loadConfig` returned. An object written by hand is not accepted. |
| `host` | Address of the instance. Default: `KITSUFORM_HOST`, then `CI_SERVER_URL`, then `https://gitlab.com`. |
| `token` | Access token. Default: `KITSUFORM_TOKEN`, then `GITLAB_TOKEN`. |
| `concurrency` | Requests at once, a whole number from 1 to 16, as on the command line. Default 4. Since 1.1.1, `planGroups` refuses any other value. |
| `env` | Used in place of `process.env` for the address, the token and the values that the policy names. |
| `groups` | Declared groups to include. All of them when absent or empty. |
| `project` | One project, by path below its group or full path. No group is compared. |
| `type` | Only the projects declared with this type. No group is compared. |
| `rotateSecrets` | Also plan writing the secrets that cannot be compared. |
| `allowMissingValues` | Plan without the values whose environment variables are absent. |

### Configuration

```ts
interface Config {
  readonly version: 1;
  readonly path: string;
  readonly hosts: readonly string[];
  readonly sources: readonly ConfigSource[];
}

interface ConfigSource {
  readonly file: string;
  readonly sha256: string;
}
```

`path` is the entry file as given, `hosts` holds every `host` statement and
`sources` the files in merge order, relative to the directory of the entry file.
The declarations also mark `Config` so that only `loadConfig` can make one.

### What planning returns

```ts
interface GroupPlans {
  readonly host: string;
  readonly groups: GroupOutcome<PlanResult>[];
  readonly notes: readonly string[];
}

interface GroupOutcome<Result = PlanResult | ApplyResult | AuditResult | ValidationResult> {
  readonly group: string;
  readonly exitCode: ExitCode;
  readonly result?: Result;
  readonly error?: Failure;
}

interface Failure {
  readonly code: string;
  readonly message: string;
}

type ExitCode = 0 | 1 | 2 | 3 | 4 | 5;
```

`notes` holds the [warnings](codes.md#warnings) of the run as lines of text, such
as `Warning [auth.expiring]: ...`. The `exitCode` of a group is `1` when it has
changes and `4` when something is blocked. A worse failure wins, in the order of
the [exit codes](exit-codes.md). `GroupPlans` has no code for the whole run.

```ts
interface PlanResult extends Coverage {
  readonly changes: readonly Change[];
  readonly blocked: readonly Blocked[];
  readonly ignoredBots: number;
}

interface Coverage {
  readonly errors: readonly TargetError[];
  readonly skipped: readonly Skipped[];
  readonly scanned: number;
  readonly excluded: number;
}

interface TargetError extends Failure {
  readonly kind: TargetKind;
  readonly path: string;
}

interface Skipped {
  readonly path: string;
  readonly reason: SkipReason;
}

type SkipReason = 'archived' | 'pending-deletion' | 'unmanaged';
```

```ts
interface Place {
  readonly id: string;
  readonly group: string;
  readonly kind: TargetKind;
  readonly path: string;
  readonly key: string;
}

interface Change extends Place {
  readonly targetId: number;
  readonly subjectId?: number;
  readonly action: Action;
  readonly from: unknown;
  readonly to: unknown;
  readonly risk: Risk;
  readonly note?: string;
}

interface Blocked extends Place {
  readonly to: unknown;
  readonly code: BlockedCode;
  readonly reason: string;
}

type TargetKind = 'group' | 'project';
type Action = 'create' | 'update' | 'delete';
type Risk = 'normal' | 'sensitive' | 'destructive';

type BlockedCode =
  | 'unavailable.setting' | 'conflict.visibility' | 'conflict.access-levels'
  | 'conflict.rule-type' | 'conflict.not-member' | 'unknown.branch'
  | 'conflict.inherited' | 'conflict.self' | 'conflict.last-owner'
  | 'conflict.own-group' | 'conflict.sharing-locked' | 'incomplete.rule'
  | 'unknown.deploy-key' | 'missing.value' | 'conflict.hidden'
  | 'conflict.masked' | 'conflict.duplicate' | 'conflict.shared-title'
  | 'unknown.user' | 'unknown.group';
```

The fields are those of the [JSON output](json-output.md).

### Documents of the command line

No function of the library returns these. Use them to type what
[`--format json`](json-output.md) prints.

```ts
interface ReportDocument {
  readonly schemaVersion: 1;
  readonly kitsuformVersion: string;
  readonly command: string;
  readonly host: string | null;
  readonly exitCode: ExitCode;
  readonly groups: readonly GroupOutcome[];
  readonly instance?: InstanceReport;
  readonly policy?: PolicyReport;
  readonly error?: Failure;
  readonly warnings: readonly Warning[];
}

interface Warning {
  readonly code: string;
  readonly message: string;
}
```

```ts
interface ApplyResult extends Coverage {
  readonly ignoredBots: number;
  readonly outcomes: readonly Outcome[];
}

interface Outcome extends Place {
  readonly status: 'applied' | 'failed' | 'blocked';
  readonly code?: string;
  readonly reason?: string;
}

interface AuditResult extends Coverage {
  readonly findings: readonly Finding[];
}

interface Finding {
  readonly path: string;
  readonly code: 'require_description' | 'require_topics' | 'require_type' | 'max_topics';
  readonly message: string;
}

interface ValidationResult {
  readonly types: readonly string[];
  readonly projects: readonly string[];
}
```

```ts
interface PolicyReport {
  readonly kind: TargetKind;
  readonly path: string;
  readonly group: string;
  readonly type?: string;
  readonly managed: boolean;
  readonly entries: readonly PolicyEntry[];
}

interface PolicyEntry {
  readonly key: string;
  readonly value: unknown;
  readonly layer: string;
  readonly at: string;
}

interface Instance {
  readonly version: string;
  readonly edition: 'CE' | 'EE' | 'unknown';
  readonly tier?: string;
}

interface InstanceReport extends Instance {
  readonly token: Omit<TokenFacts, 'userId'> & { readonly kind: TokenKind };
}

interface TokenFacts {
  readonly name: string;
  readonly userId: number;
  readonly scopes: readonly string[];
  readonly expiresAt: string | null;
}

type TokenKind = 'personal' | 'project' | 'group' | 'bot' | 'unknown';
```

### Saved plans

No function reads, writes or applies a saved plan. The types describe the file
that [`plan --out`](apply-behavior.md#saved-plans) writes.

```ts
interface SavedPlan {
  readonly schemaVersion: 1;
  readonly kitsuformVersion: string;
  readonly host: string;
  readonly userId: number;
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly configDigest: string;
  readonly sources: Config['sources'];
  readonly selectors: {
    readonly groups: readonly string[];
    readonly project?: string;
    readonly type?: string;
    readonly rotateSecrets?: boolean;
  };
  readonly groups: readonly {
    readonly path: string;
    readonly id: number;
    readonly changes: readonly SavedChange[];
    readonly blocked: readonly Blocked[];
  }[];
}

interface SavedChange extends Change {
  readonly identity?: readonly string[];
}
```

## Not in the library

| You look for | What to use |
| --- | --- |
| Apply, or apply a saved plan | [`kitsuform apply`](commands.md) |
| Save a plan | `kitsuform plan --out` |
| Audit, `inspect config`, `inspect instance`, `init` | The [commands](commands.md), with `--format json` where they have it |
| Validate a policy | `loadConfig`, which throws what `config validate` reports |
| The list of codes | The [codes reference](codes.md) |
| The JSON schemas | The files under `schema/` of the installed package. They cannot be imported by package path. |

## Stability

Since 1.0.0, what the package root exports keeps its name, its arguments and what
it returns throughout `1.x`. A minor version can add exports and members of a type
that Kitsuform returns, so ignore what you do not know. Of a `Config`, use only
`version`, `path`, `hosts` and `sources`, and pass the object back as it is. The
text of messages and notes is not covered. See
[what stays the same in 1.x](../releases/compatibility.md#what-stays-the-same-in-1x).

The entry point is [`src/index.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.3.1/src/index.ts).
