/** Applying a built plan. The only place that gets a client that can write. */

import { outcomeExit, worstExit } from '../exit.js';
import { createWriter } from '../gitlab/client.js';
import type {
  ApplyResult,
  BuiltGroup,
  BuiltPlan,
  Decision,
  ExitCode,
  GroupOutcome,
  Outcome,
  PlanResult,
} from '../types/index.js';
import { applyProject, untouched } from './project.js';

/** The exit code that the projects that could not be read give. */
function unreadExit(exitCode: ExitCode, result: PlanResult): ExitCode {
  if (result.errors.length === 0) return 0;
  return exitCode === 5 || exitCode === 3 ? exitCode : 4;
}

/**
 * Apply what was decided, project after project. Every planned change ends in
 * exactly one outcome.
 */
export async function executePlan(
  plan: BuiltPlan,
  decision: Decision,
): Promise<GroupOutcome<ApplyResult>[]> {
  const { reader, client, instance } = plan.session;
  const writer = createWriter(client);

  const execute = async ({ outcome, projects }: BuiltGroup): Promise<GroupOutcome<ApplyResult>> => {
    const { group, result, error, exitCode } = outcome;
    if (!result) return { group, exitCode, ...(error ? { error } : {}) };
    const why = !decision.proceed
      ? { code: 'declined', message: 'It was not confirmed.' }
      : decision.refused.has(group)
        ? {
            code: 'destructive.not-allowed',
            message:
              'The group has destructive changes, so none of it was applied. Pass --allow-destructive.',
          }
        : undefined;
    const outcomes: Outcome[] = [];
    for (const project of projects) {
      outcomes.push(
        ...(why ? untouched(project, why) : await applyProject(reader, writer, instance, project)),
      );
    }
    const { errors, skipped, scanned, excluded } = result;
    return {
      group,
      exitCode: worstExit([unreadExit(exitCode, result), ...outcomes.map(outcomeExit)]),
      result: { outcomes, errors, skipped, scanned, excluded },
    };
  };

  const groups: GroupOutcome<ApplyResult>[] = [];
  for (const group of plan.groups) groups.push(await execute(group));
  return groups;
}
