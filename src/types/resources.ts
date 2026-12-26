import type { ResolvedPolicy } from './config.js';
import type { Writer } from './gitlab-write.js';
import type { Instance, Reader } from './gitlab.js';
import type { Blocked, BlockedCode, Change, Failure, TargetKind, Warning } from './report.js';

/** The group or project an adapter works on. */
export interface Resource {
  readonly id: number;
  readonly fullPath: string;
  /** Id of the group it is in, `0` for a top-level group. */
  readonly namespaceId: number;
}

/** What the plan of the groups above and below allows a visibility to become. */
export interface Bounds {
  /** What the group above will have, when the policy manages it. */
  readonly ceiling?: string;
  /** The widest thing that will be left inside a group. */
  readonly floor?: { readonly path: string; readonly visibility: string };
}

/** A group or project, with what the policy asks of it. */
export interface Target {
  /** The declared group. */
  readonly group: string;
  readonly kind: TargetKind;
  readonly resource: Resource;
  readonly policy: ResolvedPolicy;
  readonly bounds?: Bounds;
}

/** What was observed about one attribute. None of these means "no value". */
export type Observed =
  | { readonly state: 'value'; readonly value: unknown }
  | { readonly state: 'unavailable' }
  | { readonly state: 'unreadable'; readonly reason: string };

/**
 * One change and what its adapter needs to make it. `data` is never shown nor
 * saved, and neither holds a secret value.
 */
export interface Planned<Data = unknown> {
  readonly change: Change;
  readonly data: Data;
  /** Applied after everything else of the project, and only if all of it succeeded. */
  readonly last?: boolean;
  /**
   * A removal that is made only when every other change of its family in the
   * project was applied.
   */
  readonly removal?: boolean;
  /**
   * A family of resources that is written first in the same project, because it
   * names what this change takes away. A removal is only made when nothing
   * failed or was blocked in either family.
   */
  readonly after?: string;
  /**
   * What must still be the same when it is written, besides `from` and `to`:
   * which object is changed, or parts of it those do not show.
   */
  readonly identity?: unknown;
  /** The users, groups and keys it names, by id, which a saved plan keeps. */
  readonly pinned?: readonly string[];
  /** A change of the visibility of a group: widening goes first, narrowing last. */
  readonly phase?: 'widen' | 'narrow';
  /** Ids of changes that must have been applied before this one. */
  readonly needs?: readonly string[];
  /** A change that an earlier one of the run may already have made. */
  readonly settles?: boolean;
}

/** What an adapter proposes for one project. */
export interface AdapterPlan<Data = unknown> {
  readonly planned: readonly Planned<Data>[];
  readonly blocked: readonly Blocked[];
  /** Ids of the bot users that are left alone. */
  readonly ignoredBots?: readonly number[];
  /** Secrets that were not compared because their environment variable is absent. */
  readonly notCompared?: number;
  /** What a person should know that no change nor blocked difference says. */
  readonly warnings?: readonly Warning[];
}

/** A user or group a policy names, or GitLab holds. */
export interface Person {
  readonly id: number;
  /** Username, or full path of the group. */
  readonly name: string;
}

/** The users and groups of one project that a family deals with. */
export interface People {
  /** By lowercase username, those that exist. */
  readonly users: ReadonlyMap<string, Person>;
  /** By lowercase full path, those that exist. */
  readonly groups: ReadonlyMap<string, Person>;
  readonly userNames: ReadonlyMap<number, string>;
  readonly groupNames: ReadonlyMap<number, string>;
  /** The level of each user that is a member of the project, directly or from above. */
  readonly members: ReadonlyMap<number, number>;
  /** Ids of the groups invited to the project itself. */
  readonly invitedGroups: ReadonlySet<number>;
  /** Ids of the looked up groups that are above the project. */
  readonly groupsAbove: ReadonlySet<number>;
  /** Ids of the looked up groups that the policy invites but GitLab does not yet. */
  readonly pendingShares: ReadonlySet<number>;
}

/** Why something a policy asks for cannot be applied. */
export interface Refusal {
  readonly code: BlockedCode;
  readonly reason: string;
}

/** Why a change was not made. */
export interface WriteFailure extends Failure {
  /** Nothing was attempted. */
  readonly blocked?: boolean;
  /** GitLab may or may not have applied it; reading again decides. */
  readonly uncertain?: boolean;
}

/** What writing needs. */
export interface ApplyContext<Subject = Target> {
  readonly reader: Reader;
  readonly writer: Writer;
  readonly target: Subject;
}

/**
 * One family of resources of a group or a project.
 */
export interface ResourceAdapter<State, Data = unknown, Subject = Target> {
  readonly family: string;
  /** Read what is needed to compare. A failed request is thrown. */
  read(reader: Reader, target: Subject): Promise<State>;
  /** Compare without contacting GitLab. */
  plan(target: Subject, state: State, instance: Instance): AdapterPlan<Data>;
  /**
   * Make the changes, in their order.
   *
   * @returns The changes that did not go through, by id.
   */
  apply(
    context: ApplyContext<Subject>,
    planned: readonly Planned<Data>[],
  ): Promise<ReadonlyMap<string, WriteFailure>>;
  /**
   * Read back what was written.
   *
   * @returns For each change GitLab does not hold, what it holds instead, by id.
   */
  verify(
    reader: Reader,
    target: Subject,
    planned: readonly Planned<Data>[],
  ): Promise<ReadonlyMap<string, string>>;
}

/** A variable to create in a group whose environment scope GitLab has to be seen to keep. */
export interface ScopedCreation {
  /** Path of the variables of the group. */
  readonly base: string;
  readonly key: string;
  readonly environment: string;
  /** The attributes to create it with, without key, value and scope. */
  readonly body: Readonly<Record<string, unknown>>;
  /** The real value, which is never part of the creation request. */
  readonly value: string;
}
