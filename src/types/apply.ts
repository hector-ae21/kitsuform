import type { Config } from './config.js';
import type { Planned, ResourceAdapter, Target } from './resources.js';
import type { Blocked, Change, GroupOutcome, PlanResult } from './report.js';
import type { Selectors, Session } from './run.js';

/** What one adapter proposes for one project. */
export interface PlannedPart {
  readonly adapter: ResourceAdapter<unknown>;
  readonly planned: readonly Planned[];
}

/** The plan of one project, with what is needed to carry it out. */
export interface ProjectPlan {
  readonly target: Target;
  readonly parts: readonly PlannedPart[];
  readonly blocked: readonly Blocked[];
}

/** One group of a built plan. */
export interface BuiltGroup {
  readonly outcome: GroupOutcome<PlanResult>;
  /** Absent when the group failed. */
  readonly id?: number;
  readonly projects: readonly ProjectPlan[];
}

/** A plan of the selected groups. */
export interface BuiltPlan {
  readonly session: Session;
  readonly config: Config;
  readonly selectors: Selectors;
  readonly groups: readonly BuiltGroup[];
}

/** A plan saved to a file, to be applied later. */
export interface SavedPlan {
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
  };
  readonly groups: readonly {
    readonly path: string;
    readonly id: number;
    readonly changes: readonly Change[];
    readonly blocked: readonly Blocked[];
  }[];
}

/** What may be applied. */
export interface Decision {
  /** `false` when the person did not agree. */
  readonly proceed: boolean;
  /** Groups that hold destructive changes that were not authorized. */
  readonly refused: ReadonlySet<string>;
}

/** Shows a plan and asks whether to apply it. */
export type Gate = (groups: readonly GroupOutcome<PlanResult>[], host: string) => Promise<Decision>;
