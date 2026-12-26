/**
 * The command line, the exit codes, the CI/CD component and the library as
 * data, and the comparison of two records of each.
 */

import ts from 'typescript';
import { parseAllDocuments } from 'yaml';
import {
  COMMANDS,
  DEFAULT_EXPIRY_MINUTES,
  MAX_CONCURRENCY,
  MAX_EXPIRY_MINUTES,
  OPTIONS,
  parseArguments,
} from '../../src/cli/arguments.js';
import { TOKEN_VARIABLES } from '../../src/config/secrets.js';
import { KitsuformError } from '../../src/errors.js';
import { failureOf, outcomeExit, worstExit } from '../../src/exit.js';
import { resolveAddress } from '../../src/gitlab/address.js';
import { DEFAULT_CONCURRENCY } from '../../src/gitlab/client.js';
import { GitLabError } from '../../src/gitlab/errors.js';
import { READ_SCOPES } from '../../src/gitlab/instance.js';
import type { ExitCode, GitLabErrorKind, Outcome } from '../../src/types/index.js';

export interface CliRecord {
  readonly commands: Record<string, string[]>;
  readonly options: Record<string, { value?: string; short?: string }>;
  readonly defaults: Record<string, string | number>;
  readonly limits: Record<string, number>;
  readonly environment: string[];
  readonly scopes: string[];
  /** Command lines that have to keep parsing. */
  readonly invocations: string[][];
}

const HOST_VARIABLES = ['KITSUFORM_HOST', 'CI_SERVER_URL'];

export function recordCli(invocations: string[][]): CliRecord {
  const parsed = parseArguments(['plan']);
  const honoured = HOST_VARIABLES.filter(
    (name) =>
      resolveAddress(undefined, { [name]: 'http://localhost:1' }).base === 'http://localhost:1',
  );
  return {
    commands: Object.fromEntries(
      Object.entries(COMMANDS).map(([name, { options }]) => [name, [...options]]),
    ),
    options: Object.fromEntries(
      Object.entries(OPTIONS).map(([name, { value, short }]) => [
        name,
        { ...(value === undefined ? {} : { value }), ...(short === undefined ? {} : { short }) },
      ]),
    ),
    defaults: {
      config: parsed.config,
      format: parsed.format,
      concurrency: DEFAULT_CONCURRENCY,
      'expires-in': DEFAULT_EXPIRY_MINUTES,
    },
    limits: { concurrency: MAX_CONCURRENCY, 'expires-in': MAX_EXPIRY_MINUTES },
    environment: [...TOKEN_VARIABLES, ...honoured],
    scopes: [...READ_SCOPES],
    invocations: invocations.filter((argv) => parses(argv)),
  };
}

export function parses(argv: readonly string[]): boolean {
  try {
    parseArguments(argv);
    return true;
  } catch (error) {
    if (error instanceof KitsuformError) return false;
    throw error;
  }
}

const gone = (what: string, before: readonly string[], after: readonly string[]): string[] =>
  before.filter((item) => !after.includes(item)).map((item) => `${what} ${item} is removed`);

export function compareCli(recorded: CliRecord, current: CliRecord): string[] {
  const found: string[] = [];
  for (const [command, options] of Object.entries(recorded.commands)) {
    const now = current.commands[command];
    if (!now) found.push(`command ${command} is removed`);
    else found.push(...gone(`option of ${command}`, options, now));
  }
  for (const [name, option] of Object.entries(recorded.options)) {
    const now = current.options[name];
    if (!now) {
      found.push(`option ${name} is removed`);
      continue;
    }
    if (now.short !== option.short) found.push(`option ${name} has another short form`);
    if ((now.value === undefined) !== (option.value === undefined)) {
      found.push(`option ${name} takes or stops taking a value`);
    } else if (option.value?.includes('|')) {
      found.push(...gone(`value of ${name}`, option.value.split('|'), now.value?.split('|') ?? []));
    }
  }
  for (const [name, value] of Object.entries(recorded.defaults)) {
    if (current.defaults[name] !== value) found.push(`default of ${name} changed`);
  }
  for (const [name, value] of Object.entries(recorded.limits)) {
    if (!((current.limits[name] ?? 0) >= value)) found.push(`limit of ${name} is lower`);
  }
  found.push(...gone('variable', recorded.environment, current.environment));
  found.push(...gone('scope', recorded.scopes, current.scopes));
  found.push(
    ...gone(
      'invocation',
      recorded.invocations.map((argv) => argv.join(' ')),
      current.invocations.map((argv) => argv.join(' ')),
    ),
  );
  return found;
}

const KINDS: readonly GitLabErrorKind[] = [
  'auth',
  'forbidden',
  'not-found',
  'rate-limit',
  'unavailable',
  'invalid',
  'moved',
  'protocol',
];

const outcome = (status: Outcome['status'], code?: string): ExitCode =>
  outcomeExit({ status, ...(code === undefined ? {} : { code }) } as Outcome);

/** What each situation a run can end in exits with. */
export function recordExits(): Record<string, number> {
  const pairs: [ExitCode, ExitCode][] = [
    [5, 3],
    [3, 2],
    [2, 4],
    [4, 1],
    [1, 0],
  ];
  return {
    ...Object.fromEntries(
      KINDS.map((kind) => [`request ${kind}`, failureOf(new GitLabError(kind, '/', '')).exitCode]),
    ),
    ...Object.fromEntries(
      pairs.map(([worse, milder]) => [`${worse} with ${milder}`, worstExit([milder, worse])]),
    ),
    'unexpected failure': failureOf(new Error('x')).exitCode,
    'applied change': outcome('applied'),
    'declined change': outcome('blocked', 'blocked.declined'),
    'blocked change': outcome('blocked', 'blocked.prerequisite'),
    'failed for permission': outcome('failed', 'gitlab.forbidden'),
    'failed change': outcome('failed', 'gitlab.invalid'),
  };
}

export function compareExits(
  recorded: Record<string, number>,
  current: Record<string, number>,
): string[] {
  return Object.entries(recorded)
    .filter(([what, code]) => current[what] !== code)
    .map(([what, code]) => `${what} no longer exits with ${code}`);
}

export function compareCodes(recorded: readonly string[], current: readonly string[]): string[] {
  return gone('code', recorded, current);
}

export interface Input {
  readonly required: boolean;
  /** Kept only where a release does not change it. */
  readonly default?: string;
  readonly regex?: string;
}

const STABLE_DEFAULTS = ['stage', 'config', 'args'];

export function recordComponent(template: string): Record<string, Input> {
  const spec = parseAllDocuments(template)[0]?.toJS() as {
    spec: { inputs: Record<string, { default?: string; regex?: string }> };
  };
  return Object.fromEntries(
    Object.entries(spec.spec.inputs).map(([name, input]) => [
      name,
      {
        required: input.default === undefined,
        ...(STABLE_DEFAULTS.includes(name) ? { default: String(input.default) } : {}),
        ...(input.regex === undefined ? {} : { regex: input.regex }),
      },
    ]),
  );
}

export function compareComponent(
  recorded: Record<string, Input>,
  current: Record<string, Input>,
): string[] {
  const found: string[] = [];
  for (const [name, input] of Object.entries(recorded)) {
    const now = current[name];
    if (!now) {
      found.push(`input ${name} is removed`);
      continue;
    }
    if (now.required && !input.required) found.push(`input ${name} is now required`);
    if (now.default !== input.default) found.push(`default of input ${name} changed`);
    if (now.regex !== input.regex) found.push(`rule of input ${name} changed`);
  }
  for (const [name, input] of Object.entries(current)) {
    if (!recorded[name] && input.required) found.push(`input ${name} is new and required`);
  }
  return found;
}

export interface Member {
  readonly type: string;
  readonly optional: boolean;
}

export interface Export {
  readonly kind: 'function' | 'class' | 'type';
  readonly members: Record<string, Member>;
  readonly returns?: string;
}

/** Types whose values a caller builds, so that they may not ask for more. */
const BUILT_BY_CALLERS = ['RunOptions', 'Connection', 'Selectors'];
/** What of a loaded policy is for callers; the rest goes back to `planGroups`. */
const VISIBLE_IN_CONFIG = ['version', 'path', 'hosts', 'sources'];

/** A type as text, a union of literals in a steady order. */
function textOf(checker: ts.TypeChecker, type: ts.Type): string {
  const parts = type.isUnion() ? type.types : [type];
  const literals = parts.every(
    (part) => part.isLiteral() || (part.flags & ts.TypeFlags.Undefined) !== 0,
  );
  const flags = ts.TypeFormatFlags.NoTruncation;
  const written = (part: ts.Type) =>
    checker.typeToString(part, undefined, flags).replaceAll(/import\("[^"]*"\)\./g, '');
  return literals ? parts.map(written).sort().join(' | ') : written(type);
}

/** The exports of a declaration file, with what a caller can see of each. */
export function recordApi(entry: string): Record<string, Export> {
  const program = ts.createProgram([entry], {
    strict: true,
    noEmit: true,
    module: ts.ModuleKind.NodeNext,
    target: ts.ScriptTarget.ES2022,
  });
  const checker = program.getTypeChecker();
  const file = program.getSourceFile(entry)!;
  const exported = checker.getExportsOfModule(checker.getSymbolAtLocation(file)!);
  const member = (symbol: ts.Symbol): [string, Member] => [
    symbol.getName(),
    {
      type: textOf(checker, checker.getTypeOfSymbolAtLocation(symbol, file)),
      optional: (symbol.flags & ts.SymbolFlags.Optional) !== 0,
    },
  ];
  const parameters = (signature: ts.Signature): Record<string, Member> =>
    Object.fromEntries(
      signature.getParameters().map((parameter, at) => {
        const [name, found] = member(parameter);
        const declared = parameter.valueDeclaration as ts.ParameterDeclaration;
        const optional = checker.isOptionalParameter(declared);
        return [`(${at}) ${name}`, { type: found.type, optional }];
      }),
    );
  const own = (symbol: ts.Symbol): boolean =>
    !symbol.declarations?.some((node) => node.getSourceFile().fileName.includes('node_modules'));

  const record = (symbol: ts.Symbol): Export => {
    const name = symbol.getName();
    const found = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
    if (found.flags & ts.SymbolFlags.Function) {
      const [signature] = checker.getTypeOfSymbolAtLocation(found, file).getCallSignatures();
      return {
        kind: 'function',
        members: parameters(signature!),
        returns: textOf(checker, signature!.getReturnType()),
      };
    }
    const type = checker.getDeclaredTypeOfSymbol(found);
    const properties = type
      .getProperties()
      .filter(own)
      .filter((item) => name !== 'Config' || VISIBLE_IN_CONFIG.includes(item.getName()));
    if (found.flags & ts.SymbolFlags.Class) {
      const [build] = checker.getTypeOfSymbolAtLocation(found, file).getConstructSignatures();
      const members = { ...parameters(build!), ...Object.fromEntries(properties.map(member)) };
      return { kind: 'class', members };
    }
    if (type.isUnion() || properties.length === 0) {
      return { kind: 'type', members: {}, returns: textOf(checker, type) };
    }
    return { kind: 'type', members: Object.fromEntries(properties.map(member)) };
  };

  return Object.fromEntries(
    exported
      .map((symbol): [string, Export] => [symbol.getName(), record(symbol)])
      .sort(([left], [right]) => left.localeCompare(right, 'en')),
  );
}

/** Whether a type text still holds all it did: the same, or a longer list of literals. */
const holds = (before: string, after: string): boolean => {
  if (before === after) return true;
  const parts = after.split(' | ');
  return /^["'\d]/.test(before) && before.split(' | ').every((part) => parts.includes(part));
};

export function compareApi(
  recorded: Record<string, Export>,
  current: Record<string, Export>,
): string[] {
  const found: string[] = [];
  for (const [name, before] of Object.entries(recorded)) {
    const after = current[name];
    if (!after) {
      found.push(`export ${name} is removed`);
      continue;
    }
    if (after.kind !== before.kind) found.push(`export ${name} is another kind`);
    if (before.returns !== undefined && !holds(before.returns, after.returns ?? '')) {
      found.push(`export ${name} returns or holds another type`);
    }
    for (const [member, held] of Object.entries(before.members)) {
      const now = after.members[member];
      if (!now) found.push(`${name}.${member} is removed`);
      else if (now.optional !== held.optional) found.push(`${name}.${member} changes optionality`);
      else if (!holds(held.type, now.type)) found.push(`${name}.${member} changes its type`);
    }
    const asks = before.kind !== 'type' || BUILT_BY_CALLERS.includes(name);
    for (const [member, now] of Object.entries(after.members)) {
      if (asks && !before.members[member] && !now.optional) {
        found.push(`${name}.${member} is new and required`);
      }
    }
  }
  return found;
}
