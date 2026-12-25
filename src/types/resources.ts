import type { ResolvedPolicy } from './config.js';
import type { Instance, ProjectRef, Reader } from './gitlab.js';
import type { Blocked, Change } from './report.js';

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

/** What an adapter proposes for one project. */
export interface AdapterPlan {
  readonly changes: readonly Change[];
  readonly blocked: readonly Blocked[];
}

/** One family of resources, such as project settings. */
export interface ResourceAdapter<State> {
  readonly family: string;
  /** Read what is needed to compare. A failed request is thrown. */
  read(reader: Reader, target: Target): Promise<State>;
  /** Compare without contacting GitLab. */
  plan(target: Target, state: State, instance: Instance): AdapterPlan;
}
