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
import { TOKEN_VARIABLES } from './config/secrets.js';
import { concealIn } from './report/conceal.js';
import { escapeJson, printableLines, redact, warningLine } from './report/format.js';
import { groupLines, instanceLines, policyLines } from './report/text.js';
import type {
  CliArguments,
  CommandName,
  CommandResult,
  ReportDocument,
  Runtime,
  Warning,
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
 * Run the command line. The token, and the values the policy reads from the
 * environment, are removed from everything written.
 *
 * @param argv - Arguments after the program name.
 * @param runtime - Environment and output; the process by default.
 * @returns The exit code.
 */
export async function main(argv: readonly string[], runtime: Runtime = PROCESS): Promise<number> {
  const tokens = TOKEN_VARIABLES.map((name) => runtime.env[name]);
  const secrets: string[] = [];
  const raised: Warning[] = [];
  const run: Runtime = { ...runtime, secrets, warnings: raised };
  const all = (): (string | undefined)[] => [...tokens, ...secrets];
  /** Each text is cleaned once, where it comes from, so that no word of a report is lost. */
  const clean = <T>(value: T): T => concealIn(value, all());
  const out = (text: string): void => runtime.stdout(text);
  const err = (text: string): void => runtime.stderr(text);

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
    const gate = createGate(args, run, { show: json ? err : out, note: err, clean });
    const waiting = (message: string): void => err(redact(message, all()));
    result =
      name === 'apply' ? await runApply(args, run, gate, waiting) : await RUNNERS[name](args, run);
  } catch (error) {
    const { failure, exitCode } = failureOf(error);
    result = { host: null, exitCode, groups: [], warnings: raised, notes: [], error: failure };
  }

  const { notes, text, ...rest } = result;
  for (const note of [...result.warnings.map(warningLine), ...notes]) {
    err(printableLines(redact(note, all())));
  }
  const shown = clean(rest);
  if (json) {
    const known = Object.hasOwn(COMMANDS, command) ? command : redact(command, all());
    const document: ReportDocument = {
      schemaVersion: 1,
      kitsuformVersion: version(),
      command: known,
      ...shown,
    };
    out(escapeJson(JSON.stringify(document, null, 2)));
  } else if (shown.error) {
    err(printableLines(shown.error.message));
  } else if (shown.instance) {
    out(instanceLines(shown.host ?? '', shown.instance).join('\n'));
  } else if (shown.policy) {
    out(policyLines(shown.policy).join('\n'));
  } else if (text !== undefined) {
    out(redact(text, all()));
  } else if (shown.groups.length > 0) {
    out(groupLines(shown.groups).join('\n'));
  }
  return result.exitCode;
}
