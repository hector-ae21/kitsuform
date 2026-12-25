/**
 * Applying the plan of one declared group: write, read back, and say how each
 * change ended.
 */

import { canonical } from '../canonical.js';
import { failureOf } from '../exit.js';
import { record } from '../gitlab/body.js';
import type {
  ApplyContext,
  Blocked,
  BuiltGroup,
  Instance,
  Outcome,
  Planned,
  Reader,
  ResourceAdapter,
  Target,
  TargetPlan,
  WriteFailure,
  Writer,
} from '../types/index.js';

function outcomeOf(
  { id, group, kind, path, key }: Omit<Outcome, 'status' | 'code' | 'reason'>,
  failure?: WriteFailure,
): Outcome {
  const address = { id, group, kind, path, key };
  if (!failure) return { ...address, status: 'applied' };
  return {
    ...address,
    status: failure.blocked ? 'blocked' : 'failed',
    code: failure.code,
    reason: failure.message,
  };
}

/** How a difference that was never applicable ends. */
function blockedOutcome(entry: Blocked): Outcome {
  return outcomeOf(entry, { code: entry.code, message: entry.reason, blocked: true });
}

/** How every change of a group ends when none of them is attempted. */
export function untouched({ groups, projects }: BuiltGroup, why: WriteFailure): Outcome[] {
  return [...groups, ...projects].flatMap((plan) => [
    ...plan.blocked.map(blockedOutcome),
    ...plan.parts.flatMap((part) =>
      part.planned.map(({ change }) => outcomeOf(change, { ...why, blocked: true })),
    ),
  ]);
}

/** What applying a group needs, and the changes of it that were made. */
interface Run {
  readonly reader: Reader;
  readonly writer: Writer;
  readonly instance: Instance;
  readonly applied: Set<string>;
}

const CHANGED: WriteFailure = {
  code: 'conflict.changed',
  message: 'GitLab changed since the plan was shown. Plan again.',
  blocked: true,
};

/** What must not differ between the change that was shown and the one written. */
const shown = ({ change, identity }: Planned): string =>
  canonical([change.action, change.from, change.to, identity]);

/** How changes end when what they wait for did not happen. */
function waiting(planned: readonly Planned[], message: string): Outcome[] {
  const failure = { code: 'blocked.prerequisite', message, blocked: true };
  return planned.map((item) => outcomeOf(item.change, failure));
}

/** The full path a group or project has now. */
async function pathOf(reader: Reader, { kind, resource }: Target): Promise<string> {
  const path = `/${kind}s/${resource.id}`;
  const query = kind === 'group' ? { with_projects: false } : undefined;
  const body = record(await reader.get(path, query), path);
  return String(body[kind === 'group' ? 'full_path' : 'path_with_namespace']);
}

/**
 * Read and plan again just before writing.
 *
 * @returns The changes that are still the same, with what is true of them now,
 * and how the others end.
 */
async function recheck(
  { reader, instance }: Run,
  target: Target,
  adapter: ResourceAdapter<unknown>,
  planned: readonly Planned[],
): Promise<{ current: Planned[]; outcomes: Outcome[] }> {
  let fresh: ReadonlyMap<string, Planned>;
  const current: Planned[] = [];
  const outcomes: Outcome[] = [];
  try {
    const now = await pathOf(reader, target);
    if (now.toLowerCase() !== target.resource.fullPath.toLowerCase()) {
      return { current, outcomes: planned.map((item) => outcomeOf(item.change, CHANGED)) };
    }
    const state = await adapter.read(reader, target);
    const again = adapter.plan(target, state, instance).planned;
    fresh = new Map(again.map((item) => [item.change.id, item]));
    for (const item of planned) {
      const found = fresh.get(item.change.id);
      if (found && shown(found) === shown(item)) current.push(found);
      else if (
        !found &&
        item.settles &&
        (await adapter.verify(reader, target, [item])).size === 0
      ) {
        outcomes.push(outcomeOf(item.change));
      } else outcomes.push(outcomeOf(item.change, CHANGED));
    }
  } catch (error) {
    const failure = { ...failureOf(error).failure, blocked: true };
    return { current: [], outcomes: planned.map((item) => outcomeOf(item.change, failure)) };
  }
  return { current, outcomes };
}

/**
 * Write changes of one adapter and read them back. A change is applied only
 * when GitLab holds it; after an answer that leaves the outcome unknown, what
 * GitLab holds decides.
 */
async function write(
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

/** Make some changes of one adapter, once what they wait for has been made. */
async function make(
  run: Run,
  target: Target,
  adapter: ResourceAdapter<unknown>,
  asked: readonly Planned[],
): Promise<Outcome[]> {
  if (asked.length === 0) return [];
  const ready = asked.filter((item) => (item.needs ?? []).every((id) => run.applied.has(id)));
  const held = waiting(
    asked.filter((item) => !ready.includes(item)),
    'A change it depends on was not made.',
  );
  if (ready.length === 0) return held;
  const { current, outcomes } = await recheck(run, target, adapter, ready);
  const context = { reader: run.reader, writer: run.writer, target };
  const all = [...held, ...outcomes, ...(await write(context, adapter, current))];
  for (const outcome of all) {
    if (outcome.status === 'applied') run.applied.add(outcome.id);
  }
  return all;
}

const allApplied = (outcomes: readonly Outcome[]): boolean =>
  outcomes.every((outcome) => outcome.status === 'applied');

/** Narrow the visibility of the groups that do, in the order given. */
async function narrow(run: Run, plans: readonly TargetPlan[]): Promise<Outcome[]> {
  const outcomes: Outcome[] = [];
  for (const { target, parts } of plans) {
    for (const { adapter, planned } of parts) {
      const items = planned.filter((item) => item.phase === 'narrow');
      outcomes.push(...(await make(run, target, adapter, items)));
    }
  }
  return outcomes;
}

/**
 * Apply the plan of one group or project, family by family: in each, what is
 * created and updated first, and its removals only when all of that was
 * applied. What waits for another family follows, and what must come last is
 * only made when nothing before it failed or was blocked.
 */
async function applyTarget(run: Run, plan: TargetPlan): Promise<Outcome[]> {
  const { target } = plan;
  const outcomes: Outcome[] = [];
  for (const { adapter, planned } of plan.parts) {
    const main = planned.filter(
      (item) => !item.last && !item.removal && !item.phase && !item.after,
    );
    const made = await make(run, target, adapter, main);
    outcomes.push(...made);

    const removals = planned.filter((item) => item.removal);
    const unmade = plan.blocked.some(
      (entry) => entry.to !== null && entry.key.startsWith(`${adapter.family}.`),
    );
    if (allApplied(made) && !unmade) {
      outcomes.push(...(await make(run, target, adapter, removals)));
      continue;
    }
    const message = 'It is only removed when every other change of its family succeeds.';
    outcomes.push(...waiting(removals, message));
  }
  for (const { adapter, planned } of plan.parts) {
    for (const item of planned.filter((entry) => entry.after)) {
      const families = [`${adapter.family}.`, `${item.after}.`];
      const concerns = (key: string): boolean => families.some((start) => key.startsWith(start));
      const held =
        item.change.action === 'delete' &&
        (!allApplied(outcomes.filter((outcome) => concerns(outcome.key))) ||
          plan.blocked.some((entry) => entry.to !== null && concerns(entry.key)));
      if (!held) outcomes.push(...(await make(run, target, adapter, [item])));
      else {
        const message = 'It is only removed when every change that concerns it succeeds.';
        outcomes.push(...waiting([item], message));
      }
    }
  }
  for (const { adapter, planned } of plan.parts) {
    const last = planned.filter((item) => item.last || item.phase === 'widen');
    if (allApplied(outcomes) && plan.blocked.length === 0) {
      outcomes.push(...(await make(run, target, adapter, last)));
      continue;
    }
    const message = `It is only made when every other change of the ${target.kind} succeeds.`;
    outcomes.push(...waiting(last, message));
  }
  return outcomes;
}

/**
 * Apply the plan of a declared group: the groups from the top, each widening its
 * visibility after its other changes, then the projects, and visibility that
 * narrows from the bottom.
 */
export async function applyGroup(
  reader: Reader,
  writer: Writer,
  instance: Instance,
  { groups, projects }: BuiltGroup,
): Promise<Outcome[]> {
  const run: Run = { reader, writer, instance, applied: new Set() };
  const outcomes = [...groups, ...projects].flatMap((plan) => plan.blocked.map(blockedOutcome));
  for (const plan of groups) outcomes.push(...(await applyTarget(run, plan)));
  for (const plan of projects) outcomes.push(...(await applyTarget(run, plan)));
  outcomes.push(...(await narrow(run, [...groups].reverse())));
  return outcomes;
}
