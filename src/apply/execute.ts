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
import { applyGroup, untouched } from './group.js';

/** The exit code that the projects that could not be read give. */
function unreadExit(exitCode: ExitCode, result: PlanResult): ExitCode {
  if (result.errors.length === 0) return 0;
  return exitCode === 5 || exitCode === 3 ? exitCode : 4;
}

/**
 * Apply what was decided, project after project. Every planned change ends in
 * exactly one outcome.
 *
 * @param waiting - Told when a write has to wait for GitLab.
 */
export async function executePlan(
  plan: BuiltPlan,
  decision: Decision,
  waiting?: (message: string) => void,
): Promise<GroupOutcome<ApplyResult>[]> {
  const { reader, client, instance } = plan.session;
  const writer = createWriter(waiting ? { ...client, waiting } : client);

  const execute = async (built: BuiltGroup): Promise<GroupOutcome<ApplyResult>> => {
    const { group, result, error, exitCode } = built.outcome;
    if (!result) return { group, exitCode, ...(error ? { error } : {}) };
    const why = !decision.proceed
      ? { code: 'blocked.declined', message: 'It was not confirmed.' }
      : decision.refused.has(group)
        ? {
            code: 'destructive.not-allowed',
            message:
              'The group has destructive changes, so none of it was applied. Pass --allow-destructive.',
          }
        : undefined;
    const outcomes: Outcome[] = why
      ? untouched(built, why)
      : await applyGroup(reader, writer, instance, built);
    const { errors, skipped, scanned, excluded, ignoredBots } = result;
    return {
      group,
      exitCode: worstExit([unreadExit(exitCode, result), ...outcomes.map(outcomeExit)]),
      result: { outcomes, errors, skipped, scanned, excluded, ignoredBots },
    };
  };

  const groups: GroupOutcome<ApplyResult>[] = [];
  for (const group of plan.groups) groups.push(await execute(group));
  return groups;
}
