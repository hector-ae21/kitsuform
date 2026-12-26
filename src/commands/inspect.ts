import { readTokenKind } from '../gitlab/instance.js';
import { openSession } from '../plan/session.js';
import type { CliArguments, CommandResult, Runtime } from '../types/index.js';

/** `inspect instance`: what is on the other side, and what the token is. */
export async function runInspectInstance(
  args: CliArguments,
  runtime: Runtime,
): Promise<CommandResult> {
  const { host, reader, instance, token, warnings } = await openSession({
    host: args.host,
    env: runtime.env,
    now: runtime.now,
    warnings: runtime.warnings,
  });
  const { name, scopes, expiresAt } = token;
  return {
    host,
    exitCode: 0,
    groups: [],
    warnings,
    notes: [],
    instance: {
      ...instance,
      token: { kind: await readTokenKind(reader), name, scopes, expiresAt },
    },
  };
}
