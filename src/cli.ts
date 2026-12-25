/** Parse, run one command, print its result and return the exit code. */

import { COMMANDS, asksForJson, helpText, parseArguments, typedCommand } from './cli/arguments.js';
import { createGate } from './cli/confirm.js';
import { terminalAsk } from './cli/terminal.js';
import { runApply } from './commands/apply.js';
import { runAudit } from './commands/audit.js';
import { runConfigValidate } from './commands/config.js';
import { runInit } from './commands/init.js';
import { runInspectConfig } from './commands/inspect-config.js';
import { runInspectInstance } from './commands/inspect.js';
import { runPlan } from './commands/plan.js';
import { failureOf } from './exit.js';
import { TOKEN_VARIABLES } from './plan/session.js';
import { escapeJson, printableLines, redact } from './report/format.js';
import { groupLines, instanceLines, policyLines } from './report/text.js';
import type {
  CliArguments,
  CommandName,
  CommandResult,
  ReportDocument,
  Runtime,
} from './types/index.js';
import { version } from './version.js';

type Runner = (args: CliArguments, runtime: Runtime) => Promise<CommandResult>;

/** The commands that change nothing. */
const RUNNERS: Readonly<Record<Exclude<CommandName, 'apply'>, Runner>> = {
  plan: runPlan,
  audit: runAudit,
  'config validate': runConfigValidate,
  'inspect config': runInspectConfig,
  init: runInit,
  'inspect instance': runInspectInstance,
};

const PROCESS: Runtime = {
  env: process.env,
  stdout: (text) => void process.stdout.write(`${text}\n`),
  stderr: (text) => void process.stderr.write(`${text}\n`),
  ...terminalAsk(),
};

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
    const name = args.command as CommandName;
    /** With JSON, standard output holds the one document, so the plan goes to the other. */
    const gate = createGate(args, runtime, { show: json ? err : out, note: err });
    result =
      name === 'apply' ? await runApply(args, runtime, gate) : await RUNNERS[name](args, runtime);
  } catch (error) {
    const { failure, exitCode } = failureOf(error);
    result = { host: null, exitCode, groups: [], notes: [], error: failure };
  }

  const { notes, text, ...rest } = result;
  for (const note of notes) err(printableLines(note));
  if (json) {
    const document: ReportDocument = {
      schemaVersion: 1,
      kitsuformVersion: version(),
      command,
      ...rest,
    };
    out(escapeJson(JSON.stringify(document, null, 2)));
  } else if (result.error) {
    err(printableLines(result.error.message));
  } else if (result.instance) {
    out(instanceLines(result.host ?? '', result.instance).join('\n'));
  } else if (result.policy) {
    out(policyLines(result.policy).join('\n'));
  } else if (text !== undefined) {
    out(text);
  } else if (result.groups.length > 0) {
    out(groupLines(result.groups).join('\n'));
  }
  return result.exitCode;
}
