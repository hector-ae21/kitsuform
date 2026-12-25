/** Applying the plan of one project: write, read back, and say how each change ended. */

import { canonical } from '../canonical.js';
import { failureOf } from '../exit.js';
import type {
  ApplyContext,
  Blocked,
  Instance,
  Outcome,
  Planned,
  ProjectPlan,
  Reader,
  ResourceAdapter,
  Target,
  WriteFailure,
  Writer,
} from '../types/index.js';

function outcomeOf(
  { id, group, project, key }: Pick<Outcome, 'id' | 'group' | 'project' | 'key'>,
  failure?: WriteFailure,
): Outcome {
  const address = { id, group, project, key };
  if (!failure) return { ...address, status: 'applied' };
  return {
    ...address,
    status: failure.blocked ? 'blocked' : 'failed',
    code: failure.code,
    reason: failure.message,
  };
}

/** How a difference that was never applicable ends. */
export function blockedOutcome(entry: Blocked): Outcome {
  return outcomeOf(entry, { code: entry.code, message: entry.reason, blocked: true });
}

/** How every change of a project ends when none of them is attempted. */
export function untouched(plan: ProjectPlan, why: WriteFailure): Outcome[] {
  const changes = plan.parts.flatMap((part) => part.planned.map((item) => item.change));
  return [
    ...plan.blocked.map(blockedOutcome),
    ...changes.map((change) => outcomeOf(change, { ...why, blocked: true })),
  ];
}

const CHANGED: WriteFailure = {
  code: 'conflict.changed',
  message: 'GitLab changed since the plan was shown. Plan again.',
  blocked: true,
};

/** What must not differ between the change that was shown and the one written. */
const shown = ({ change, identity }: Planned): string =>
  canonical([change.action, change.from, change.to, identity]);

/**
 * Read and plan again just before writing.
 *
 * @returns The changes that are still the same, with what is true of them now,
 * and how the others end.
 */
async function recheck(
  { reader, target }: ApplyContext<Target>,
  instance: Instance,
  adapter: ResourceAdapter<unknown>,
  planned: readonly Planned[],
): Promise<{ current: Planned[]; outcomes: Outcome[] }> {
  let fresh: ReadonlyMap<string, Planned>;
  try {
    const state = await adapter.read(reader, target);
    const again = adapter.plan(target, state, instance).planned;
    fresh = new Map(again.map((item) => [item.change.id, item]));
  } catch (error) {
    const failure = { ...failureOf(error).failure, blocked: true };
    return { current: [], outcomes: planned.map((item) => outcomeOf(item.change, failure)) };
  }
  const current: Planned[] = [];
  const outcomes: Outcome[] = [];
  for (const item of planned) {
    const found = fresh.get(item.change.id);
    if (found && shown(found) === shown(item)) current.push(found);
    else outcomes.push(outcomeOf(item.change, CHANGED));
  }
  return { current, outcomes };
}

/**
 * Make changes of one adapter and read them back. A change is applied only when
 * GitLab holds it; after an answer that leaves the outcome unknown, what GitLab
 * holds decides.
 */
async function run(
  context: ApplyContext<Target>,
  instance: Instance,
  adapter: ResourceAdapter<unknown>,
  asked: readonly Planned[],
): Promise<Outcome[]> {
  if (asked.length === 0) return [];
  const { current: planned, outcomes } = await recheck(context, instance, adapter, asked);
  if (planned.length === 0) return outcomes;
  const failures = await adapter.apply(context, planned).catch((error: unknown) => {
    const failure: WriteFailure = { ...failureOf(error).failure, uncertain: true };
    return new Map(planned.map((item) => [item.change.id, failure]));
  });
  const doubtful = planned.filter((item) => {
    const failure = failures.get(item.change.id);
    return !failure || (failure.uncertain && !failure.blocked);
  });

  let mismatches: ReadonlyMap<string, string> = new Map();
  let unreadable: WriteFailure | undefined;
  if (doubtful.length > 0) {
    try {
      mismatches = await adapter.verify(context.reader, context.target, doubtful);
    } catch (error) {
      const { message } = failureOf(error).failure;
      unreadable = {
        code: 'verify.unreadable',
        message: `The write could not be read back. ${message}`,
      };
    }
  }

  const written = planned.map(({ change }) => {
    const failure = failures.get(change.id);
    if (failure && (failure.blocked || !failure.uncertain)) return outcomeOf(change, failure);
    if (unreadable) return outcomeOf(change, failure ?? unreadable);
    const held = mismatches.get(change.id);
    if (held === undefined) return outcomeOf(change);
    return outcomeOf(change, failure ?? { code: 'verify.mismatch', message: held });
  });
  return [...outcomes, ...written];
}

const allApplied = (outcomes: readonly Outcome[]): boolean =>
  outcomes.every((outcome) => outcome.status === 'applied');

/** How changes end when what they wait for did not happen. */
function waiting(planned: readonly Planned[], message: string): Outcome[] {
  const failure = { code: 'blocked.prerequisite', message, blocked: true };
  return planned.map((item) => outcomeOf(item.change, failure));
}

/**
 * Apply the plan of one project, family by family: in each, what is created and
 * updated first, and its removals only when all of that was applied. What must
 * come last is only made when nothing before it failed or was blocked.
 */
export async function applyProject(
  reader: Reader,
  writer: Writer,
  instance: Instance,
  plan: ProjectPlan,
): Promise<Outcome[]> {
  const context = { reader, writer, target: plan.target };
  const outcomes = plan.blocked.map(blockedOutcome);
  for (const { adapter, planned } of plan.parts) {
    const main = planned.filter((item) => !item.last && !item.removal);
    const made = await run(context, instance, adapter, main);
    outcomes.push(...made);

    const removals = planned.filter((item) => item.removal);
    const unmade = plan.blocked.some(
      (entry) => entry.to !== null && entry.key.startsWith(`${adapter.family}.`),
    );
    if (allApplied(made) && !unmade) {
      outcomes.push(...(await run(context, instance, adapter, removals)));
      continue;
    }
    const message = 'It is only removed when every other change of its family succeeds.';
    outcomes.push(...waiting(removals, message));
  }
  for (const { adapter, planned } of plan.parts) {
    const last = planned.filter((item) => item.last);
    if (allApplied(outcomes)) {
      outcomes.push(...(await run(context, instance, adapter, last)));
      continue;
    }
    const message = 'It is only made when every other change of the project succeeds.';
    outcomes.push(...waiting(last, message));
  }
  return outcomes;
}
