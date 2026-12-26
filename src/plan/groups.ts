/** The public way to plan. */

import { checkHostStatements } from '../gitlab/address.js';
import type { GroupOutcome, PlanResult, RunOptions } from '../types/index.js';
import { buildPlan } from './build.js';
import { openSession } from './session.js';

/** The plans of the groups, and where they were read from. */
export interface GroupPlans {
  readonly host: string;
  readonly groups: GroupOutcome<PlanResult>[];
  /** Warnings for the person running it. */
  readonly notes: readonly string[];
}

/**
 * Compare every selected project with the policy. Only reads.
 *
 * @throws KitsuformError or GitLabError when nothing can be compared at all.
 */
export async function planGroups(options: RunOptions): Promise<GroupPlans> {
  const { config } = options;
  const session = await openSession(options, (address) =>
    checkHostStatements(config.hosts, address),
  );
  const { groups, notes } = await buildPlan(session, config, options);
  const outcomes = groups.map((group) => group.outcome);
  return { host: session.host, groups: outcomes, notes: [...session.notes, ...notes] };
}
