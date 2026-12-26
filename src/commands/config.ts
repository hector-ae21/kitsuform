import { readPolicy } from '../config/load.js';
import type { CliArguments, CommandResult } from '../types/index.js';

/** `config validate`: check the policy without contacting GitLab. */
export async function runConfigValidate(args: CliArguments): Promise<CommandResult> {
  const config = readPolicy(args.config);
  return {
    host: null,
    exitCode: 0,
    warnings: [],
    notes: [],
    groups: config.groups.map((group) => ({
      group: group.path,
      exitCode: 0 as const,
      result: {
        types: [...group.types.keys()],
        projects: [...group.projects.values()].map((project) => project.path),
      },
    })),
  };
}
