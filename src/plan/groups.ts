/** The public way to plan. */

import { policySecrets } from '../config/policy-secrets.js';
import { TOKEN_VARIABLES } from '../config/secrets.js';
import { checkHostStatements } from '../gitlab/address.js';
import { concealIn } from '../report/conceal.js';
import { warningLine } from '../report/format.js';
import type { GroupOutcome, LoadedConfig, PlanResult, RunOptions } from '../types/index.js';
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
 * Compare every selected project with the policy. Only reads. The token and the
 * values the policy reads from the environment are removed from what is returned.
 *
 * @throws KitsuformError or GitLabError when nothing can be compared at all.
 */
export async function planGroups(options: RunOptions): Promise<GroupPlans> {
  const config = options.config as LoadedConfig;
  const read = policySecrets(config, options.env ?? process.env);
  const session = await openSession({ ...options, secrets: read }, (address) =>
    checkHostStatements(config.hosts, address),
  );
  const { groups, warnings } = await buildPlan(session, config, options);
  const outcomes = groups.map((group) => group.outcome);
  const notes = [...session.warnings, ...warnings].map(warningLine);
  const secrets = [
    session.client.token,
    ...TOKEN_VARIABLES.map((name) => session.env[name]),
    ...session.secrets,
  ];
  return concealIn({ host: session.host, groups: outcomes, notes }, secrets);
}
