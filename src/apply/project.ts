/** Applying the plan of one project: write, read back, and say how each change ended. */

import { failureOf } from '../exit.js';
import type {
  ApplyContext,
  Blocked,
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

/**
 * Make the changes of one adapter and read them back. A change is applied only
 * when GitLab holds it; after an answer that leaves the outcome unknown, what
 * GitLab holds decides.
 */
async function run(
  context: ApplyContext<Target>,
  adapter: ResourceAdapter<unknown>,
  planned: readonly Planned[],
): Promise<Outcome[]> {
  if (planned.length === 0) return [];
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

  return planned.map(({ change }) => {
    const failure = failures.get(change.id);
    if (failure && (failure.blocked || !failure.uncertain)) return outcomeOf(change, failure);
    if (unreadable) return outcomeOf(change, failure ?? unreadable);
    const held = mismatches.get(change.id);
    if (held === undefined) return outcomeOf(change);
    return outcomeOf(change, failure ?? { code: 'verify.mismatch', message: held });
  });
}

/**
 * Apply the plan of one project, family by family. What must come last is only
 * made when nothing before it failed or was blocked.
 */
export async function applyProject(
  reader: Reader,
  writer: Writer,
  plan: ProjectPlan,
): Promise<Outcome[]> {
  const context = { reader, writer, target: plan.target };
  const outcomes = plan.blocked.map(blockedOutcome);
  for (const { adapter, planned } of plan.parts) {
    const main = planned.filter((item) => !item.last);
    outcomes.push(...(await run(context, adapter, main)));
  }
  for (const { adapter, planned } of plan.parts) {
    const last = planned.filter((item) => item.last);
    if (outcomes.every((outcome) => outcome.status === 'applied')) {
      outcomes.push(...(await run(context, adapter, last)));
      continue;
    }
    const message = 'It is only made when every other change of the project succeeds.';
    const failure = { code: 'blocked.prerequisite', message, blocked: true };
    outcomes.push(...last.map((item) => outcomeOf(item.change, failure)));
  }
  return outcomes;
}
