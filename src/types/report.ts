import type { InstanceReport } from './gitlab.js';

/** The documented exit codes. */
export type ExitCode = 0 | 1 | 2 | 3 | 4 | 5;

/** A failure, as reported. */
export interface Failure {
  readonly code: string;
  readonly message: string;
}

/**
 * How much attention a change deserves. `destructive` removes something GitLab
 * does not keep.
 */
export type Risk = 'normal' | 'sensitive' | 'destructive';

/** What a change does to the resource. */
export type Action = 'create' | 'update' | 'delete';

/** One difference from the policy that can be applied. */
export interface Change {
  /** `<project full path>#<key>`. */
  readonly id: string;
  readonly group: string;
  readonly project: string;
  readonly projectId: number;
  /** `section.setting`, or `family.name` for an entry of a list. */
  readonly key: string;
  readonly action: Action;
  /** What GitLab holds, `null` when the resource does not exist. */
  readonly from: unknown;
  /** What it should hold, `null` when it should not exist. */
  readonly to: unknown;
  readonly risk: Risk;
}

/** Why a difference cannot be applied. */
export type BlockedCode =
  | 'unavailable.setting'
  | 'conflict.visibility'
  | 'conflict.access-levels'
  | 'conflict.inherited'
  | 'incomplete.rule'
  | 'unknown.deploy-key';

/** A difference that cannot be applied, and why. */
export interface Blocked {
  readonly id: string;
  readonly group: string;
  readonly project: string;
  readonly key: string;
  readonly to: unknown;
  readonly code: BlockedCode;
  readonly reason: string;
}

/** How one planned change ended. */
export interface Outcome {
  readonly id: string;
  readonly group: string;
  readonly project: string;
  readonly key: string;
  readonly status: 'applied' | 'failed' | 'blocked';
  /** Present unless it was applied. */
  readonly code?: string;
  readonly reason?: string;
}

/** A project that could not be read. */
export interface ProjectError extends Failure {
  readonly project: string;
}

/** Why a project was left alone. */
export type SkipReason = 'archived' | 'pending-deletion' | 'unmanaged';

/** A project that was left alone. */
export interface Skipped {
  readonly project: string;
  readonly reason: SkipReason;
}

/** What every walk over the projects of a group reports. */
export interface Coverage {
  readonly errors: readonly ProjectError[];
  readonly skipped: readonly Skipped[];
  /** Projects that were compared or checked. */
  readonly scanned: number;
  /** Projects left out by `exclude`. */
  readonly excluded: number;
}

/** The plan of one group. */
export interface PlanResult extends Coverage {
  readonly changes: readonly Change[];
  readonly blocked: readonly Blocked[];
}

/** What was done to one group. */
export interface ApplyResult extends Coverage {
  readonly outcomes: readonly Outcome[];
}

/** One audit rule a project does not meet. */
export interface Finding {
  readonly project: string;
  readonly rule: 'require_description' | 'require_topics' | 'require_type' | 'max_topics';
  readonly message: string;
}

/** The audit of one group. */
export interface AuditResult extends Coverage {
  readonly findings: readonly Finding[];
}

/** What `config validate` says about one group. */
export interface ValidationResult {
  readonly types: readonly string[];
  readonly projects: readonly string[];
}

/** One declared group, with its result or the failure that replaced it. */
export interface GroupOutcome<Result = PlanResult | ApplyResult | AuditResult | ValidationResult> {
  readonly group: string;
  readonly exitCode: ExitCode;
  readonly result?: Result;
  readonly error?: Failure;
}

/** What a command returns. Commands never print. */
export interface CommandResult {
  readonly host: string | null;
  readonly exitCode: ExitCode;
  readonly groups: readonly GroupOutcome[];
  readonly instance?: InstanceReport;
  readonly error?: Failure;
  /** Warnings for standard error. */
  readonly notes: readonly string[];
}

/** The JSON document of a run. */
export interface ReportDocument extends Omit<CommandResult, 'notes'> {
  readonly schemaVersion: 1;
  readonly kitsuformVersion: string;
  readonly command: string;
}
