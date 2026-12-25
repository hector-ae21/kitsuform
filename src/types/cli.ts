/** The options of the command line, by name. */
export type OptionName =
  'config' | 'host' | 'group' | 'project' | 'type' | 'concurrency' | 'format' | 'help' | 'version';

/** The commands, as typed. */
export type CommandName = 'plan' | 'audit' | 'config validate' | 'inspect instance';

/** A parsed command line. */
export interface CliArguments {
  readonly command?: CommandName;
  readonly help: boolean;
  readonly version: boolean;
  readonly config: string;
  readonly host?: string;
  readonly groups: readonly string[];
  readonly project?: string;
  readonly type?: string;
  readonly concurrency?: number;
  readonly format: 'text' | 'json';
}

/** Where a run reads its environment and writes its output. */
export interface Runtime {
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly stdout: (text: string) => void;
  readonly stderr: (text: string) => void;
  /** Milliseconds since the epoch. */
  readonly now?: () => number;
}
