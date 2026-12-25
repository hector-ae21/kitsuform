import { loadConfig } from '../config/load.js';
import { declaredSecrets } from '../config/secrets.js';
import { worstExit } from '../exit.js';
import { checkHostStatements } from '../gitlab/address.js';
import { buildPlan } from '../plan/build.js';
import { isComplete, savedPlanOf, writeSavedPlan } from '../plan/saved.js';
import { openSession } from '../plan/session.js';
import { quote } from '../report/format.js';
import type { CliArguments, CommandResult, Runtime } from '../types/index.js';

const DEFAULT_EXPIRY_MINUTES = 60;

/** `plan`: what differs from the policy, saved to a file when asked. */
export async function runPlan(args: CliArguments, runtime: Runtime): Promise<CommandResult> {
  const config = loadConfig(args.config);
  const secrets = declaredSecrets(config, runtime.env);
  runtime.conceal?.(secrets);
  const session = await openSession(
    { host: args.host, concurrency: args.concurrency, env: runtime.env, now: runtime.now },
    (address) => checkHostStatements(config.hosts, address),
  );
  const plan = await buildPlan(session, config, args);
  const notes = [...session.notes];
  if (args.out !== undefined && isComplete(plan)) {
    const minutes = args.expiresIn ?? DEFAULT_EXPIRY_MINUTES;
    const saved = savedPlanOf(plan, minutes, (runtime.now ?? Date.now)());
    writeSavedPlan(args.out, saved, session.client.token, secrets);
    notes.push(`Plan saved to ${quote(args.out)}, valid until ${saved.expiresAt}.`);
  } else if (args.out !== undefined) {
    notes.push('The plan was not saved: something could not be read.');
  }
  const groups = plan.groups.map((group) => group.outcome);
  return {
    host: session.host,
    groups,
    notes,
    exitCode: worstExit(groups.map((group) => group.exitCode)),
  };
}
