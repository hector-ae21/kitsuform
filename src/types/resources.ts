import type { ResolvedPolicy } from './config.js';
import type { Writer } from './gitlab-write.js';
import type { Instance, ProjectRef, Reader } from './gitlab.js';
import type { Blocked, Change, Failure } from './report.js';

/** The project an adapter works on. */
export interface Target {
  readonly group: string;
  readonly project: ProjectRef;
  readonly policy: ResolvedPolicy;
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
   * What must still be the same when it is written, besides `from` and `to`:
   * which object is changed, or parts of it those do not show.
   */
  readonly identity?: unknown;
}

/** What an adapter proposes for one project. */
export interface AdapterPlan<Data = unknown> {
  readonly planned: readonly Planned<Data>[];
  readonly blocked: readonly Blocked[];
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
 * One family of resources. The subject is a project; families that belong to a
 * group can use another.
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
