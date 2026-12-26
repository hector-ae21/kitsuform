import type { InstanceReport } from './gitlab.js';

/** The documented exit codes. */
export type ExitCode = 0 | 1 | 2 | 3 | 4 | 5;

/** A failure, as reported. */
export interface Failure {
  readonly code: string;
  readonly message: string;
}

/**
 * How much attention a change deserves. `destructive` removes something, even
 * to make it again, or makes GitLab discard data.
 */
export type Risk = 'normal' | 'sensitive' | 'destructive';

/** What a change does to the resource. */
export type Action = 'create' | 'update' | 'delete';

/** What a change is made to. */
export type TargetKind = 'group' | 'project';

/** Where a difference is. */
export interface Place {
  /** `<full path>#<key>`. */
  readonly id: string;
  /** The declared group it was found through. */
  readonly group: string;
  readonly kind: TargetKind;
  /** Full path of the group or project. */
  readonly path: string;
  /** `section.setting`, or `family.name` for an entry of a list or a map. */
  readonly key: string;
}

/** One difference from the policy that can be applied. */
export interface Change extends Place {
  readonly targetId: number;
  /** Id of the user, group, label, webhook or key the change is about, when it exists already. */
  readonly subjectId?: number;
  readonly action: Action;
  /** What GitLab holds, `null` when the resource does not exist. */
  readonly from: unknown;
  /** What it should hold, `null` when it should not exist. */
  readonly to: unknown;
  readonly risk: Risk;
  /** What else the change does, for the person who approves it. */
  readonly note?: string;
}

/** Why a difference cannot be applied. */
export type BlockedCode =
  | 'unavailable.setting'
  | 'conflict.visibility'
  | 'conflict.access-levels'
  | 'conflict.rule-type'
  | 'conflict.not-member'
  | 'unknown.branch'
  | 'conflict.inherited'
  | 'conflict.self'
  | 'conflict.last-owner'
  | 'conflict.own-group'
  | 'conflict.sharing-locked'
  | 'incomplete.rule'
  | 'unknown.deploy-key'
  | 'missing.value'
  | 'conflict.hidden'
  | 'conflict.masked'
  | 'conflict.duplicate'
  | 'conflict.shared-title'
  | 'unknown.user'
  | 'unknown.group';

/** A difference that cannot be applied, and why. */
export interface Blocked extends Place {
  readonly to: unknown;
  readonly code: BlockedCode;
  readonly reason: string;
}

/** How one planned change ended. */
export interface Outcome extends Place {
  readonly status: 'applied' | 'failed' | 'blocked';
  /** Present unless it was applied. */
  readonly code?: string;
  readonly reason?: string;
}

/** A group or project that could not be read. */
export interface TargetError extends Failure {
  readonly kind: TargetKind;
  readonly path: string;
}

/** Why a project was left alone. */
export type SkipReason = 'archived' | 'pending-deletion' | 'unmanaged';

/** A project that was left alone. */
export interface Skipped {
  readonly path: string;
  readonly reason: SkipReason;
}

/** What every walk over the projects of a group reports. */
export interface Coverage {
  readonly errors: readonly TargetError[];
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
  /** Bot members, which are never touched. */
  readonly ignoredBots: number;
}

/** What was done to one group. */
export interface ApplyResult extends Coverage {
  /** Bot members, which are never touched. */
  readonly ignoredBots: number;
  readonly outcomes: readonly Outcome[];
}

/** One audit rule a project does not meet. */
export interface Finding {
  /** Full path of the project. */
  readonly path: string;
  /** The audit rule. */
  readonly code: 'require_description' | 'require_topics' | 'require_type' | 'max_topics';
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

/** One key of a resolved policy, and where it was written. */
export interface PolicyEntry {
  readonly key: string;
  readonly value: unknown;
  /** `defaults`, `types.<name>`, `projects.<path>`, the group or the subgroup. */
  readonly layer: string;
  /** `file:line`. */
  readonly at: string;
}

/** The answer of `inspect config`. */
export interface PolicyReport {
  readonly kind: TargetKind;
  readonly path: string;
  readonly group: string;
  readonly type?: string;
  /** `false` when the project is excluded or has `manage: false`. */
  readonly managed: boolean;
  readonly entries: readonly PolicyEntry[];
}

/** One declared group, with its result or the failure that replaced it. */
export interface GroupOutcome<Result = PlanResult | ApplyResult | AuditResult | ValidationResult> {
  readonly group: string;
  readonly exitCode: ExitCode;
  readonly result?: Result;
  readonly error?: Failure;
}

/** Something the person running it should know, which does not change the exit code. */
export interface Warning {
  readonly code: string;
  readonly message: string;
}

/** What a command returns. Commands never print. */
export interface CommandResult {
  readonly host: string | null;
  readonly exitCode: ExitCode;
  readonly groups: readonly GroupOutcome[];
  readonly instance?: InstanceReport;
  readonly policy?: PolicyReport;
  /** A document to print as it is, such as the file `init` writes. */
  readonly text?: string;
  readonly error?: Failure;
  readonly warnings: readonly Warning[];
  /** What else to say on standard error. */
  readonly notes: readonly string[];
}

/** The JSON document of a run. */
export interface ReportDocument extends Omit<CommandResult, 'notes' | 'text'> {
  readonly schemaVersion: 1;
  readonly kitsuformVersion: string;
  readonly command: string;
}
