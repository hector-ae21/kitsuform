/** The command line, declared as data. */

import { KitsuformError } from '../errors.js';
import { DEFAULT_CONCURRENCY } from '../gitlab/client.js';
import { quote } from '../report/format.js';
import type { CliArguments, CommandName, OptionName } from '../types/index.js';

const MAX_CONCURRENCY = 16;

/** Every option, with the placeholder of its value when it takes one. */
export const OPTIONS: Readonly<
  Record<OptionName, { readonly value?: string; readonly short?: string; readonly help: string }>
> = {
  config: { value: '<file>', help: 'Policy file (default: kitsuform.yml)' },
  host: {
    value: '<url>',
    help: 'Instance address (default: KITSUFORM_HOST, CI_SERVER_URL or https://gitlab.com)',
  },
  group: { value: '<path>', help: 'Only this declared group; may be repeated' },
  project: { value: '<path>', help: 'Only this project, by path below its group or full path' },
  type: { value: '<name>', help: 'Only the projects declared with this type' },
  concurrency: {
    value: '<n>',
    help: `Requests at once, 1 to ${MAX_CONCURRENCY} (default: ${DEFAULT_CONCURRENCY})`,
  },
  format: { value: 'text|json', help: 'Output format (default: text)' },
  help: { short: '-h', help: 'Show this help' },
  version: { short: '-v', help: 'Show the version' },
};

const READ_OPTIONS: readonly OptionName[] = [
  'config',
  'host',
  'group',
  'project',
  'type',
  'concurrency',
  'format',
];

/** Every command, with the options it uses besides `--help` and `--version`. */
export const COMMANDS: Readonly<
  Record<CommandName, { readonly help: string; readonly options: readonly OptionName[] }>
> = {
  plan: { help: 'Show what differs from the policy', options: READ_OPTIONS },
  audit: { help: 'Report projects that miss the audit rules', options: READ_OPTIONS },
  'config validate': {
    help: 'Check the policy file, without contacting GitLab',
    options: ['config', 'format'],
  },
  'inspect instance': {
    help: 'Show the version of GitLab and the facts of the token',
    options: ['host', 'format'],
  },
};

/** The help text, built from the tables. */
export function helpText(): string {
  const row = (left: string, right: string): string => `  ${left.padEnd(28)}${right}`;
  return [
    'Usage: kitsuform <command> [options]',
    '',
    'Compare GitLab projects with a YAML policy. This version only reads.',
    '',
    'Commands:',
    ...Object.entries(COMMANDS).map(([name, { help }]) => row(`kitsuform ${name}`, help)),
    '',
    'Options:',
    ...Object.entries(OPTIONS).map(([name, { value, help }]) =>
      row(`--${name}${value ? ` ${value}` : ''}`, help),
    ),
    '',
    'Options of each command:',
    ...Object.entries(COMMANDS).map(
      ([name, { options }]) => `  ${name}: ${options.map((option) => `--${option}`).join(' ')}`,
    ),
    '',
    'The token is read from KITSUFORM_TOKEN or GITLAB_TOKEN.',
    'Exit codes: 0 nothing to do, 1 changes or findings, 2 usage or policy,',
    '3 authentication or permission, 4 blocked or unread, 5 GitLab failed.',
  ].join('\n');
}

function usage(message: string, code: string): KitsuformError {
  return new KitsuformError(`${message} Run "kitsuform --help".`, `usage.${code}`);
}

/** Split the arguments into the command words and the values of each option. */
function split(argv: readonly string[]): {
  words: string[];
  values: Map<OptionName, string[]>;
} {
  const words: string[] = [];
  const values = new Map<OptionName, string[]>();
  for (let at = 0; at < argv.length; at += 1) {
    const typed = argv[at] ?? '';
    if (!typed.startsWith('-')) {
      words.push(typed);
      continue;
    }
    const equals = typed.indexOf('=');
    const flag = equals < 0 ? typed : typed.slice(0, equals);
    const name = (Object.keys(OPTIONS) as OptionName[]).find(
      (option) => flag === `--${option}` || flag === OPTIONS[option].short,
    );
    if (!name) throw usage(`Unknown option ${quote(flag)}.`, 'unknown-option');
    let value = equals < 0 ? undefined : typed.slice(equals + 1);
    if (OPTIONS[name].value === undefined) {
      if (value !== undefined) throw usage(`--${name} takes no value.`, 'invalid-value');
      value = '';
    } else {
      const next = argv[at + 1];
      if (value === undefined && next !== undefined && !next.startsWith('-')) {
        value = next;
        at += 1;
      }
      if (!value) throw usage(`--${name} needs a value.`, 'missing-value');
    }
    const held = values.get(name) ?? [];
    if (held.length > 0 && name !== 'group') {
      throw usage(`--${name} is given twice.`, 'repeated-option');
    }
    values.set(name, [...held, value]);
  }
  return { words, values };
}

/**
 * Parse the arguments.
 *
 * @throws KitsuformError when one is unknown, lacks its value or is not used by the command.
 */
export function parseArguments(argv: readonly string[]): CliArguments {
  const { words, values } = split(argv);
  const one = (name: OptionName): string | undefined => values.get(name)?.[0];
  const help = values.has('help');
  const version = values.has('version');
  const typed = words.join(' ');
  const command = (Object.keys(COMMANDS) as CommandName[]).find((name) => name === typed);
  if (!help && !version) {
    if (!command) {
      const message = typed ? `Unknown command ${quote(typed)}.` : 'No command given.';
      throw usage(message, 'unknown-command');
    }
    const unused = [...values.keys()].filter((name) => !COMMANDS[command].options.includes(name));
    if (unused.length > 0) {
      const listed = unused.map((name) => `--${name}`).join(', ');
      throw usage(`"${command}" does not use ${listed}.`, 'unused-option');
    }
  }

  const format = one('format') ?? 'text';
  if (format !== 'text' && format !== 'json') {
    throw usage('--format must be text or json.', 'invalid-value');
  }
  const written = one('concurrency');
  const concurrency = written === undefined ? undefined : Number(written);
  if (
    concurrency !== undefined &&
    !(Number.isInteger(concurrency) && concurrency >= 1 && concurrency <= MAX_CONCURRENCY)
  ) {
    const message = `--concurrency must be a whole number from 1 to ${MAX_CONCURRENCY}.`;
    throw usage(message, 'invalid-value');
  }

  const host = one('host');
  const project = one('project');
  const type = one('type');
  return {
    ...(command ? { command } : {}),
    help,
    version,
    config: one('config') ?? 'kitsuform.yml',
    groups: values.get('group') ?? [],
    format,
    ...(host === undefined ? {} : { host }),
    ...(project === undefined ? {} : { project }),
    ...(type === undefined ? {} : { type }),
    ...(concurrency === undefined ? {} : { concurrency }),
  };
}

/** Whether JSON was asked for, even by arguments that cannot be understood. */
export function asksForJson(argv: readonly string[]): boolean {
  return argv.some(
    (arg, at) => arg === '--format=json' || (arg === '--format' && argv[at + 1] === 'json'),
  );
}

/** The command words as typed, for the report of arguments that could not be parsed. */
export function typedCommand(argv: readonly string[]): string {
  const words = argv.filter((arg, at) => {
    const before = argv[at - 1] ?? '';
    const taken = before.startsWith('--') && OPTIONS[before.slice(2) as OptionName]?.value;
    return !arg.startsWith('-') && !taken;
  });
  return words.slice(0, 2).join(' ');
}
