import type { Warning } from './report.js';
/** The options of the command line, by name. */
export type OptionName =
  | 'config'
  | 'host'
  | 'group'
  | 'project'
  | 'type'
  | 'concurrency'
  | 'format'
  | 'out'
  | 'expires-in'
  | 'plan'
  | 'yes'
  | 'allow-destructive'
  | 'rotate-secrets'
  | 'allow-missing-values'
  | 'help'
  | 'version';

/** The commands, as typed. */
export type CommandName =
  'plan' | 'apply' | 'audit' | 'config validate' | 'inspect config' | 'inspect instance' | 'init';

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
  /** Where `plan` saves the plan, or where `init` writes the policy. */
  readonly out?: string;
  /** Minutes a saved plan stays valid. */
  readonly expiresIn?: number;
  /** The saved plan `apply` carries out. */
  readonly plan?: string;
  readonly yes: boolean;
  readonly allowDestructive: boolean;
  readonly rotateSecrets: boolean;
  readonly allowMissingValues: boolean;
}

/** Where a run reads its environment and writes its output. */
export interface Runtime {
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly stdout: (text: string) => void;
  readonly stderr: (text: string) => void;
  /** Ask the person at the terminal. Absent when there is none. */
  readonly ask?: (question: string) => Promise<string>;
  /** Milliseconds since the epoch. */
  readonly now?: () => number;
  /** Values to remove from everything written; a run adds those it reads. */
  readonly secrets?: string[];
  /** The warnings a run has raised so far, which are reported if it fails. */
  readonly warnings?: Warning[];
}
