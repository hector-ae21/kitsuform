import type { Config } from './config.js';
import type { ClientOptions, Instance, ProjectRef, Reader, TokenFacts } from './gitlab.js';
import type { Warning } from './report.js';
import type { Target } from './resources.js';

/** Which projects a run is about. */
export interface Selectors {
  /** Declared groups to include; all when empty or absent. */
  readonly groups?: readonly string[] | undefined;
  /** One project, by path below its group or by full path. */
  readonly project?: string | undefined;
  /** Only the projects declared with this type. */
  readonly type?: string | undefined;
  /** Also write the secrets that GitLab does not let be compared. */
  readonly rotateSecrets?: boolean | undefined;
  /**
   * Plan without the values whose environment variables are absent. Such a plan
   * is not meant to be saved or applied.
   */
  readonly allowMissingValues?: boolean | undefined;
}

/** A project as the walk over a group finds it. */
export interface ProjectTarget extends Target {
  readonly kind: 'project';
  readonly resource: ProjectRef;
}

/** How to reach GitLab. */
export interface Connection {
  /** Instance address; `KITSUFORM_HOST`, `CI_SERVER_URL` or gitlab.com when absent. */
  readonly host?: string | undefined;
  /** Access token; `KITSUFORM_TOKEN` or `GITLAB_TOKEN` when absent. */
  readonly token?: string | undefined;
  /** Requests at once, a whole number from 1 to 16; 4 when absent. */
  readonly concurrency?: number | undefined;
  readonly env?: Readonly<Record<string, string | undefined>> | undefined;
}

/** A connection as the commands open it. */
export interface SessionConnection extends Connection {
  /** Milliseconds since the epoch. */
  readonly now?: (() => number) | undefined;
  /** Values to remove from errors; the run adds those the policy reads. */
  readonly secrets?: string[] | undefined;
  /** Gets the warnings of the run as they arise, so that a failure keeps them. */
  readonly warnings?: Warning[] | undefined;
}

/** What `planGroups` needs. */
export interface RunOptions extends Connection, Selectors {
  readonly config: Config;
}

/** A checked connection, ready for requests. */
export interface Session {
  readonly host: string;
  /** Where the secrets the policy names are read from. */
  readonly env: Readonly<Record<string, string | undefined>>;
  /** Values the run read from the environment, which errors never repeat. */
  readonly secrets: string[];
  readonly reader: Reader;
  readonly instance: Instance;
  readonly token: TokenFacts;
  /** What a client of this connection is created with. */
  readonly client: ClientOptions;
  readonly warnings: readonly Warning[];
}

/** The policy `init` read from GitLab. */
export interface Snapshot {
  readonly yaml: string;
  /** What GitLab holds that the file leaves out, one line each. */
  readonly omitted: readonly string[];
  /** Projects and subgroups that were read. */
  readonly projects: number;
  readonly subgroups: number;
  /** What is left out on purpose, as a sentence. */
  readonly never: string;
}
