import { executePlan } from '../apply/execute.js';
import { readPolicy } from '../config/load.js';
import { policySecrets } from '../config/policy-secrets.js';
import { worstExit } from '../exit.js';
import { checkHostStatements } from '../gitlab/address.js';
import { buildPlan } from '../plan/build.js';
import { checkSavedConfig, checkSavedSession, compareSaved, readSavedPlan } from '../plan/saved.js';
import { openSession } from '../plan/session.js';
import type { CliArguments, CommandResult, Gate, Runtime } from '../types/index.js';

/**
 * `apply`: plan, ask, write and read back.
 *
 * @param gate - Shows the plan and says what may be applied.
 * @param waiting - Told when a write has to wait for GitLab.
 */
export async function runApply(
  args: CliArguments,
  runtime: Runtime,
  gate: Gate,
  waiting?: (message: string) => void,
): Promise<CommandResult> {
  const config = readPolicy(args.config);
  const saved = args.plan === undefined ? undefined : readSavedPlan(args.plan);
  if (saved) checkSavedConfig(saved, config, (runtime.now ?? Date.now)());
  const secrets = runtime.secrets ?? [];
  secrets.push(...policySecrets(config, runtime.env));

  const session = await openSession(
    {
      host: args.host,
      concurrency: args.concurrency,
      env: runtime.env,
      now: runtime.now,
      secrets,
      warnings: runtime.warnings,
    },
    (address) => checkHostStatements(config.hosts, address),
    true,
  );
  if (saved) checkSavedSession(saved, session);
  const plan = await buildPlan(session, config, saved?.selectors ?? args);
  runtime.warnings?.push(...plan.warnings);
  if (saved) compareSaved(saved, plan);

  const decision = await gate(
    plan.groups.map((group) => group.outcome),
    session.host,
  );
  const groups = await executePlan(plan, decision, waiting);
  return {
    host: session.host,
    groups,
    warnings: [...session.warnings, ...plan.warnings],
    notes: [],
    exitCode: worstExit(groups.map((group) => group.exitCode)),
  };
}
