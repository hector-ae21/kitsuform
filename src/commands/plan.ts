import { loadConfig } from '../config/load.js';
import { worstExit } from '../exit.js';
import { planGroups } from '../plan/groups.js';
import type { CliArguments, CommandResult, Runtime } from '../types/index.js';

/** `plan`: what differs from the policy. */
export async function runPlan(args: CliArguments, runtime: Runtime): Promise<CommandResult> {
  const { host, groups, notes } = await planGroups({
    config: loadConfig(args.config),
    host: args.host,
    groups: args.groups,
    project: args.project,
    type: args.type,
    concurrency: args.concurrency,
    env: runtime.env,
    now: runtime.now,
  });
  return { host, groups, notes, exitCode: worstExit(groups.map((group) => group.exitCode)) };
}
