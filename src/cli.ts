/** Parse, run one command, print its result and return the exit code. */

import { readFileSync } from 'node:fs';
import { COMMANDS, asksForJson, helpText, parseArguments, typedCommand } from './cli/arguments.js';
import { runAudit } from './commands/audit.js';
import { runConfigValidate } from './commands/config.js';
import { runInspectInstance } from './commands/inspect.js';
import { runPlan } from './commands/plan.js';
import { failureOf } from './exit.js';
import { TOKEN_VARIABLES } from './plan/session.js';
import { printableLines, redact } from './report/format.js';
import { groupLines, instanceLines } from './report/text.js';
import type {
  CliArguments,
  CommandName,
  CommandResult,
  ReportDocument,
  Runtime,
} from './types/index.js';

const RUNNERS: Readonly<
  Record<CommandName, (args: CliArguments, runtime: Runtime) => Promise<CommandResult>>
> = {
  plan: runPlan,
  audit: runAudit,
  'config validate': runConfigValidate,
  'inspect instance': runInspectInstance,
};

const PROCESS: Runtime = {
  env: process.env,
  stdout: (text) => void process.stdout.write(`${text}\n`),
  stderr: (text) => void process.stderr.write(`${text}\n`),
};

function version(): string {
  const manifest = readFileSync(new URL('../package.json', import.meta.url), 'utf8');
  return (JSON.parse(manifest) as { version: string }).version;
}

/**
 * Run the command line. The token is removed from everything written.
 *
 * @param argv - Arguments after the program name.
 * @param runtime - Environment and output; the process by default.
 * @returns The exit code.
 */
export async function main(argv: readonly string[], runtime: Runtime = PROCESS): Promise<number> {
  const secrets = TOKEN_VARIABLES.map((name) => runtime.env[name]);
  const out = (text: string): void => runtime.stdout(redact(text, secrets));
  const err = (text: string): void => runtime.stderr(redact(text, secrets));

  let json = asksForJson(argv);
  let command = typedCommand(argv);
  let result: CommandResult;
  try {
    const args = parseArguments(argv);
    if (args.help) {
      out(helpText());
      return 0;
    }
    if (args.version) {
      out(version());
      return 0;
    }
    json = args.format === 'json';
    command = Object.keys(COMMANDS).find((name) => name === args.command) ?? command;
    result = await RUNNERS[args.command as CommandName](args, runtime);
  } catch (error) {
    const { failure, exitCode } = failureOf(error);
    result = { host: null, exitCode, groups: [], notes: [], error: failure };
  }

  const { notes, ...rest } = result;
  for (const note of notes) err(printableLines(note));
  if (json) {
    const document: ReportDocument = {
      schemaVersion: 1,
      kitsuformVersion: version(),
      command,
      ...rest,
    };
    out(JSON.stringify(document, null, 2));
  } else if (result.error) {
    err(printableLines(result.error.message));
  } else if (result.instance) {
    out(instanceLines(result.host ?? '', result.instance).join('\n'));
  } else {
    out(groupLines(result.groups).join('\n'));
  }
  return result.exitCode;
}
