import type { Config } from './config.js';
import type { ClientOptions, Instance, Reader, TokenFacts } from './gitlab.js';

/** Which projects a run is about. */
export interface Selectors {
  /** Declared groups to include; all when empty or absent. */
  readonly groups?: readonly string[] | undefined;
  /** One project, by path below its group or by full path. */
  readonly project?: string | undefined;
  /** Only the projects declared with this type. */
  readonly type?: string | undefined;
}

/** How to reach GitLab. */
export interface Connection {
  /** Instance address; `KITSUFORM_HOST`, `CI_SERVER_URL` or gitlab.com when absent. */
  readonly host?: string | undefined;
  /** Access token; `KITSUFORM_TOKEN` or `GITLAB_TOKEN` when absent. */
  readonly token?: string | undefined;
  readonly concurrency?: number | undefined;
  readonly env?: Readonly<Record<string, string | undefined>> | undefined;
  readonly now?: (() => number) | undefined;
}

/** What `planGroups` needs. */
export interface RunOptions extends Connection, Selectors {
  readonly config: Config;
}

/** A checked connection, ready for requests. */
export interface Session {
  readonly host: string;
  readonly reader: Reader;
  readonly instance: Instance;
  readonly token: TokenFacts;
  /** What a client of this connection is created with. */
  readonly client: ClientOptions;
  readonly notes: readonly string[];
}
