---
title: API de la biblioteca
description: Todas las funciones, clases y tipos que exporta el paquete Kitsuform para cargar una política y planificar desde tu propio programa.
---

El paquete `@hector21/kitsuform` es además una biblioteca. Carga una política y
planifica. No exporta ninguna función que cambie GitLab.

```console
npm install @hector21/kitsuform@1.3.0
```

Necesita Node.js 24 o posterior y es un módulo ES: usa `import`. `require()`
falla con `ERR_PACKAGE_PATH_NOT_EXPORTED`. Incluye las declaraciones de tipos.

```js
import { GitLabError, KitsuformError, loadConfig, planGroups } from '@hector21/kitsuform';
```

Esos cuatro son los únicos valores que exporta. Todo lo demás de esta página son
tipos.

<a id="examples"></a>
## Ejemplos

Los dos usan esta política:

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

<a id="load-a-policy"></a>
### Cargar una política

Solo lee ficheros. No necesita token.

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

Muestra la versión, las sentencias `host` y los ficheros leídos:

```text
1 [] [ 'kitsuform.yml' ]
```

<a id="plan"></a>
### Planificar

Toma la dirección y el token del entorno, como la línea de comandos, y solo lee.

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

Con dos proyectos, `api` y `web`, la salida es:

```text
https://gitlab.example.com
my-company exit 1 
  my-company/api features.wiki: "enabled" -> "disabled" [normal]
  my-company/api merge.method: "merge" -> "ff" [normal]
  my-company/web features.wiki: "enabled" -> "disabled" [normal]
```

<a id="functions"></a>
## Funciones

### loadConfig

```ts
function loadConfig(path: string): Config;
```

Lee un fichero de política y todo lo que importa, y lo comprueba. Es síncrona, no
contacta con nada y no lee ninguna variable de entorno.

| Elemento | Descripción |
| --- | --- |
| `path` | El fichero de entrada. Una ruta relativa parte del directorio actual. |
| Devuelve | Una [`Config`](#configuration) para pasar a `planGroups`. |
| Lanza | `KitsuformError` con `config.unreadable` si no se puede leer el fichero de entrada, `config.invalid` con todos los problemas de todos los ficheros, o `usage.invalid-host` si una clave `host` no es una dirección admitida. |

### planGroups

```ts
function planGroups(options: RunOptions): Promise<GroupPlans>;
```

Compara con la política cada grupo y proyecto seleccionado. Solo lee. Quita de lo
que devuelve el token y los valores que la política lee del entorno. No imprime
nada.

| Elemento | Descripción |
| --- | --- |
| `options` | [`RunOptions`](#options). |
| Devuelve | [`GroupPlans`](#what-planning-returns). |
| Lanza | `KitsuformError` o `GitLabError`, cuando no se puede comparar nada. |

Lanza en estos casos:

| Error | Cuándo |
| --- | --- |
| `KitsuformError` `usage.invalid-value` | `concurrency` no es un número entero de 1 a 16. Desde 1.1.1. |
| `KitsuformError` `auth.missing`, `auth.malformed` | No hay token, o no puede serlo. |
| `KitsuformError` `auth.inactive`, `auth.scope` | El token está revocado o inactivo, o no puede leer. |
| `KitsuformError` `usage.invalid-host`, `config.host-mismatch` | La dirección no se admite, o no es la de la política. |
| `KitsuformError` `usage.unknown-group`, `usage.unknown-type`, `usage.unknown-project` | Un selector nombra algo que no está. |
| `GitLabError` | GitLab rechaza el token, no se puede alcanzar o responde algo inesperado al abrir la conexión. |

El fallo de un grupo no lanza: ese grupo tiene `error` en lugar de `result`. Un
proyecto que no se puede leer está en `result.errors`.

Los mensajes son los de la línea de comandos, así que algunos nombran sus
opciones, como `--host`.

<a id="errors"></a>
## Errores

Los dos extienden `Error`, con `name` igual al nombre de la clase. Sus mensajes no
contienen secretos.

### KitsuformError

Un fallo que detecta Kitsuform. Usa `code`, uno de los
[códigos](codes.md), y `exitCode`, el [código de salida](exit-codes.md) que daría
la línea de comandos. `exitCode` es `2` cuando el constructor no recibe ninguno.

```ts
class KitsuformError extends Error {
  constructor(message: string, code: string, exitCode?: ExitCode);
  readonly code: string;
  readonly exitCode: ExitCode;
}
```

### GitLabError

Una petición a la que GitLab no respondió como se pedía. `path` es la ruta dentro
de la API, sin su consulta, y `status` el estado HTTP cuando hubo respuesta. No
tiene `code` ni `exitCode`. Cuando un resultado lo recoge, su código es
`gitlab.` seguido de `kind`.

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

<a id="types"></a>
## Tipos

<a id="options"></a>
### Opciones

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

| Opción | Significado |
| --- | --- |
| `config` | Lo que devolvió `loadConfig`. No se admite un objeto escrito a mano. |
| `host` | Dirección de la instancia. Por defecto: `KITSUFORM_HOST`, después `CI_SERVER_URL`, después `https://gitlab.com`. |
| `token` | Token de acceso. Por defecto: `KITSUFORM_TOKEN`, después `GITLAB_TOKEN`. |
| `concurrency` | Peticiones a la vez, un número entero de 1 a 16, como en la línea de comandos. Por defecto 4. Desde 1.1.1, `planGroups` rechaza cualquier otro valor. |
| `env` | Se usa en lugar de `process.env` para la dirección, el token y los valores que nombra la política. |
| `groups` | Grupos declarados que se incluyen. Todos si falta o está vacía. |
| `project` | Un proyecto, por su ruta dentro del grupo o completa. No se compara ningún grupo. |
| `type` | Solo los proyectos declarados con este tipo. No se compara ningún grupo. |
| `rotateSecrets` | Planifica además la escritura de los secretos que no se pueden comparar. |
| `allowMissingValues` | Planifica sin los valores cuyas variables de entorno faltan. |

<a id="configuration"></a>
### Configuración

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

`path` es el fichero de entrada tal como se dio, `hosts` contiene cada sentencia
`host` y `sources` los ficheros en el orden en que se combinan, relativos al
directorio del fichero de entrada. Las declaraciones marcan además `Config` para
que solo `loadConfig` pueda crear una.

<a id="what-planning-returns"></a>
### Lo que devuelve la planificación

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

`notes` contiene las [advertencias](codes.md#warnings) de la ejecución como líneas
de texto, como `Warning [auth.expiring]: ...`. El `exitCode` de un grupo es `1`
cuando tiene cambios y `4` cuando algo está bloqueado. Un fallo peor gana, en el
orden de los [códigos de salida](exit-codes.md). `GroupPlans` no tiene un código
para toda la ejecución.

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

Los campos son los de la [salida JSON](json-output.md).

<a id="documents-of-the-command-line"></a>
### Documentos de la línea de comandos

Ninguna función de la biblioteca los devuelve. Úsalos para tipar lo que imprime
[`--format json`](json-output.md).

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

<a id="saved-plans"></a>
### Planes guardados

Ninguna función lee, escribe ni aplica un plan guardado. Los tipos describen el
fichero que escribe [`plan --out`](apply-behavior.md#saved-plans).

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

<a id="not-in-the-library"></a>
## Lo que no está en la biblioteca

| Buscas | Qué usar |
| --- | --- |
| Aplicar, o aplicar un plan guardado | [`kitsuform apply`](commands.md) |
| Guardar un plan | `kitsuform plan --out` |
| Auditar, `inspect config`, `inspect instance`, `init` | Los [comandos](commands.md), con `--format json` donde lo tienen |
| Validar una política | `loadConfig`, que lanza lo que informa `config validate` |
| La lista de códigos | La [referencia de códigos](codes.md) |
| Los esquemas JSON | Los ficheros de `schema/` del paquete instalado. No se pueden importar por ruta de paquete. |

<a id="stability"></a>
## Estabilidad

Desde 1.0.0, lo que exporta la raíz del paquete conserva su nombre, sus argumentos
y lo que devuelve en toda la línea `1.x`. Una versión menor puede añadir
exportaciones y miembros a un tipo que Kitsuform devuelve, así que ignora lo que
no conozcas. De una `Config`, usa solo `version`, `path`, `hosts` y `sources`, y
devuelve el objeto tal cual. El texto de los mensajes y las notas no está
cubierto. Consulta
[qué se mantiene en 1.x](../releases/compatibility.md#what-stays-the-same-in-1x).

El punto de entrada es [`src/index.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.3.0/src/index.ts).
