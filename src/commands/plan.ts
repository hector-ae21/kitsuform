import { DEFAULT_EXPIRY_MINUTES } from '../cli/arguments.js';
import { readPolicy } from '../config/load.js';
import { policySecrets } from '../config/policy-secrets.js';
import { worstExit } from '../exit.js';
import { checkHostStatements } from '../gitlab/address.js';
import { buildPlan } from '../plan/build.js';
import { isComplete, savedPlanOf, writeSavedPlan } from '../plan/saved.js';
import { openSession } from '../plan/session.js';
import { quote } from '../report/format.js';
import type { CliArguments, CommandResult, Runtime } from '../types/index.js';

/** `plan`: what differs from the policy, saved to a file when asked. */
export async function runPlan(args: CliArguments, runtime: Runtime): Promise<CommandResult> {
  const config = readPolicy(args.config);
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
  );
  const plan = await buildPlan(session, config, args);
  runtime.warnings?.push(...plan.warnings);
  const warnings = [...session.warnings, ...plan.warnings];
  const notes: string[] = [];
  if (args.out !== undefined && isComplete(plan)) {
    const minutes = args.expiresIn ?? DEFAULT_EXPIRY_MINUTES;
    const saved = savedPlanOf(plan, minutes, (runtime.now ?? Date.now)());
    writeSavedPlan(args.out, saved, session.client.token, session.secrets);
    notes.push(`Plan saved to ${quote(args.out)}, valid until ${saved.expiresAt}.`);
  } else if (args.out !== undefined) {
    warnings.push({
      code: 'plan.not-saved',
      message: 'The plan was not saved: something could not be read.',
    });
  }
  const groups = plan.groups.map((group) => group.outcome);
  return {
    host: session.host,
    groups,
    warnings,
    notes,
    exitCode: worstExit(groups.map((group) => group.exitCode)),
  };
}
