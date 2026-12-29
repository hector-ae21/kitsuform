/** The command line, declared as data. */

import { KitsuformError } from '../errors.js';
import { DEFAULT_CONCURRENCY, MAX_CONCURRENCY } from '../gitlab/client.js';
import { quote } from '../report/format.js';
import type { CliArguments, CommandName, OptionName } from '../types/index.js';

export { MAX_CONCURRENCY };
/** The longest `--expires-in` takes. */
export const MAX_EXPIRY_MINUTES = 10_080;
/** How long a saved plan is valid without `--expires-in`. */
export const DEFAULT_EXPIRY_MINUTES = 60;

/** Every option, with the placeholder of its value when it takes one. */
export const OPTIONS: Readonly<
  Record<OptionName, { readonly value?: string; readonly short?: string; readonly help: string }>
> = {
  config: { value: '<file>', help: 'Policy file (default: kitsuform.yml)' },
  host: {
    value: '<url>',
    help: 'Instance address (default: KITSUFORM_HOST, CI_SERVER_URL or https://gitlab.com)',
  },
  group: {
    value: '<path>',
    help: 'Only this declared group, and may be repeated; the group of "init" and "inspect config"',
  },
  project: { value: '<path>', help: 'Only this project, by path below its group or full path' },
  type: { value: '<name>', help: 'Only the projects declared with this type' },
  concurrency: {
    value: '<n>',
    help: `Requests at once, 1 to ${MAX_CONCURRENCY} (default: ${DEFAULT_CONCURRENCY})`,
  },
  format: { value: 'text|json', help: 'Output format (default: text)' },
  out: { value: '<file>', help: 'The file "plan" saves the plan to, or "init" writes' },
  'expires-in': {
    value: '<minutes>',
    help: `Minutes the saved plan is valid, 1 to ${MAX_EXPIRY_MINUTES} (default: ${DEFAULT_EXPIRY_MINUTES})`,
  },
  plan: { value: '<file>', help: 'Apply this saved plan, if GitLab still gives the same one' },
  yes: { help: 'Apply without asking' },
  'allow-destructive': { help: 'Also apply changes that remove what GitLab does not keep' },
  'allow-missing-values': {
    help: 'Do not compare values whose environment variable is absent; not with --out',
  },
  'rotate-secrets': {
    help: 'Also write hidden variables and webhook tokens, which cannot be compared',
  },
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
  plan: {
    help: 'Show what differs from the policy',
    options: [...READ_OPTIONS, 'rotate-secrets', 'allow-missing-values', 'out', 'expires-in'],
  },
  apply: {
    help: 'Plan, ask, change GitLab and read it back',
    options: [...READ_OPTIONS, 'rotate-secrets', 'plan', 'yes', 'allow-destructive'],
  },
  audit: { help: 'Report projects that miss the audit rules', options: READ_OPTIONS },
  'config validate': {
    help: 'Check the policy file, without contacting GitLab',
    options: ['config', 'format'],
  },
  'inspect config': {
    help: 'Show what applies to a group or project, and where it is written',
    options: ['config', 'group', 'project', 'format'],
  },
  init: {
    help: 'Write a policy from what a group has now',
    options: ['host', 'group', 'out', 'concurrency'],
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
    'Keep GitLab groups and projects the way a YAML policy says. Only "apply" changes anything.',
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
 * Parse the arguments. No argument at all asks for the help.
 *
 * @throws KitsuformError when one is unknown, lacks its value or is not used by the command.
 */
export function parseArguments(argv: readonly string[]): CliArguments {
  const { words, values } = split(argv);
  const one = (name: OptionName): string | undefined => values.get(name)?.[0];
  const help = argv.length === 0 || values.has('help');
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

  if (values.has('plan')) {
    const chosen = (['group', 'project', 'type', 'rotate-secrets'] as const).filter((name) =>
      values.has(name),
    );
    if (chosen.length > 0) {
      const listed = chosen.map((name) => `--${name}`).join(', ');
      throw usage(`A saved plan has its own selection, so it takes no ${listed}.`, 'unused-option');
    }
  }
  if (values.has('allow-missing-values') && values.has('out')) {
    const message = 'A plan with values that were not compared cannot be saved, so no --out.';
    throw usage(message, 'unused-option');
  }
  if (values.has('expires-in') && !values.has('out')) {
    throw usage('--expires-in is only used with --out.', 'unused-option');
  }

  if (command === 'init' && values.get('group')?.length !== 1 && !help) {
    throw usage('"init" needs one --group.', 'missing-value');
  }
  if (command === 'inspect config' && !help) {
    const chosen = (values.get('group')?.length ?? 0) + (values.get('project')?.length ?? 0);
    if (chosen !== 1)
      throw usage('"inspect config" needs one --group or --project.', 'missing-value');
  }

  const format = one('format') ?? 'text';
  if (format !== 'text' && format !== 'json') {
    throw usage('--format must be text or json.', 'invalid-value');
  }
  /** A whole number from 1 to `maximum`, when the option is given. */
  const count = (name: OptionName, maximum: number): number | undefined => {
    const written = one(name);
    if (written === undefined) return undefined;
    const number = Number(written);
    if (Number.isInteger(number) && number >= 1 && number <= maximum) return number;
    throw usage(`--${name} must be a whole number from 1 to ${maximum}.`, 'invalid-value');
  };
  const concurrency = count('concurrency', MAX_CONCURRENCY);
  const expiresIn = count('expires-in', MAX_EXPIRY_MINUTES);

  const out = one('out');
  const plan = one('plan');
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
    yes: values.has('yes'),
    allowDestructive: values.has('allow-destructive'),
    rotateSecrets: values.has('rotate-secrets'),
    allowMissingValues: values.has('allow-missing-values'),
    ...(out === undefined ? {} : { out }),
    ...(plan === undefined ? {} : { plan }),
    ...(expiresIn === undefined ? {} : { expiresIn }),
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
