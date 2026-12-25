import { loadConfig } from '../config/load.js';
import { declaredSecrets } from '../config/secrets.js';
import type { CliArguments, CommandResult, Runtime } from '../types/index.js';

/** `config validate`: check the policy without contacting GitLab. */
export async function runConfigValidate(
  args: CliArguments,
  runtime: Runtime,
): Promise<CommandResult> {
  const config = loadConfig(args.config);
  runtime.conceal?.(declaredSecrets(config, runtime.env));
  return {
    host: null,
    exitCode: 0,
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
