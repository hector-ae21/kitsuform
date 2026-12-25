import { executePlan } from '../apply/execute.js';
import { loadConfig } from '../config/load.js';
import { declaredSecrets } from '../config/secrets.js';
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
  const config = loadConfig(args.config);
  runtime.conceal?.(declaredSecrets(config, runtime.env));
  const saved = args.plan === undefined ? undefined : readSavedPlan(args.plan);
  if (saved) checkSavedConfig(saved, config, (runtime.now ?? Date.now)());

  const session = await openSession(
    { host: args.host, concurrency: args.concurrency, env: runtime.env, now: runtime.now },
    (address) => checkHostStatements(config.hosts, address),
    true,
  );
  if (saved) checkSavedSession(saved, session);
  const plan = await buildPlan(session, config, saved?.selectors ?? args);
  if (saved) compareSaved(saved, plan);

  const decision = await gate(
    plan.groups.map((group) => group.outcome),
    session.host,
  );
  const groups = await executePlan(plan, decision, waiting);
  return {
    host: session.host,
    groups,
    notes: session.notes,
    exitCode: worstExit(groups.map((group) => group.exitCode)),
  };
}
