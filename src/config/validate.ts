/** Checking parsed data against the shape of the file. */

import { quote } from '../report/format.js';
import { fingerprintOf } from '../resources/deploy-keys/public-key.js';
import { normalizeColor } from '../resources/labels/colors.js';
import { isWebhookUrl } from '../resources/webhooks/url.js';
import type { Shape } from '../types/index.js';
import { TOKEN_VARIABLES } from './secrets.js';

/** A problem, and the keys that lead to it. */
export interface Problem {
  readonly path: readonly string[];
  readonly message: string;
}

/** Whether a value is a mapping. */
export function isMapping(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Collect every way a value departs from its shape. The messages never repeat
 * a value, which could be a secret.
 */
export function validate(
  shape: Shape,
  value: unknown,
  path: readonly string[] = [],
  today = '',
): Problem[] {
  if (value === null && shape.nullable) return [];
  const name = path.length === 0 ? 'the file' : quote(path.join('.'));
  const expect = (holds: boolean, what: string): Problem[] =>
    holds ? [] : [{ path, message: `${name} must be ${what}` }];

  switch (shape.kind) {
    case 'const':
      return expect(value === shape.value, String(shape.value));
    case 'text': {
      const length = typeof value === 'string' ? [...value].length : -1;
      if (length < (shape.minLength ?? 0) || length > (shape.maxLength ?? Infinity)) {
        return expect(false, textRule(shape.minLength, shape.maxLength));
      }
      const rule = shape.format && FORMATS[shape.format];
      return rule ? expect(rule.holds(value as string), rule.what) : [];
    }
    case 'list':
      if (!Array.isArray(value)) return expect(false, 'a list');
      return [...validateEntries(shape, value, path), ...repeated(shape, value, path)];
    case 'grant':
      return validateGrant(shape.levels, value, path, today);
    case 'boolean':
      return expect(typeof value === 'boolean', 'true or false');
    case 'integer':
      return expect(
        Number.isInteger(value) &&
          (value as number) >= shape.minimum &&
          (value as number) <= shape.maximum,
        `a whole number from ${shape.minimum} to ${shape.maximum}`,
      );
    case 'choice':
      return expect(
        typeof value === 'string' && shape.values.includes(value),
        `one of ${shape.values.join(', ')}`,
      );
    case 'access':
      return validateAccess(shape, value, path);
    case 'branches':
      return expect(
        value === 'all protected' ||
          (Array.isArray(value) &&
            value.every((item) => typeof item === 'string' && FORMATS.name.holds(item))),
        '"all protected" or a list of branch names',
      );
    case 'texts': {
      const { values } = shape;
      const rule = shape.format && FORMATS[shape.format];
      if (rule) {
        return expect(
          Array.isArray(value) &&
            value.every((item) => typeof item === 'string' && rule.holds(item)),
          `a list, each ${rule.what}`,
        );
      }
      if (values) {
        return expect(
          Array.isArray(value) && value.every((item) => values.includes(item as string)),
          `a list of: ${values.join(', ')}`,
        );
      }
      return expect(
        Array.isArray(value) && value.every((item) => typeof item === 'string' && item !== ''),
        'a list of texts. Write numbers and true or false in quotes',
      );
    }
    case 'object':
      if (!isMapping(value)) return expect(false, 'a mapping of keys to values');
      return Object.entries(value).flatMap(([key, held]) => {
        const field = Object.hasOwn(shape.fields, key) ? shape.fields[key] : undefined;
        if (field) return validate(field, held, [...path, key], today);
        const where = path.length === 0 ? 'at the top of the file' : `in ${name}`;
        const near = closest(key, Object.keys(shape.fields));
        const message = `unknown key ${quote(key)} ${where}. Did you mean "${near}"?`;
        return [{ path: [...path, key], message }];
      });
    case 'map': {
      if (!isMapping(value)) return expect(false, 'a mapping of names to values');
      const seen = new Map<string, string>();
      return Object.entries(value).flatMap(([key, held]) => {
        const at = [...path, key];
        const problems = validate(shape.values, held, at, today);
        const rule = shape.names && NAMES[shape.names];
        if (key === '' || key.startsWith('/') || key.endsWith('/')) {
          const message = `${quote(at.join('.'))} needs a name without "/" at either end`;
          problems.push({ path: at, message });
        } else if (rule && !rule.holds(key)) {
          problems.push({ path: at, message: `${quote(at.join('.'))} needs ${rule.what}` });
        }
        const folded = shape.foldsCase ? key.toLowerCase() : key;
        const other = seen.get(folded);
        if (other !== undefined) {
          const message = `${name} declares both ${quote(other)} and ${quote(key)}, which are one path to GitLab. Keep one`;
          problems.push({ path: at, message });
        }
        seen.set(folded, key);
        return problems;
      });
    }
  }
}

/** Whether a name can be part of the address of a resource. */
const addressable = (text: string): boolean => text !== '.' && text !== '..';

const FORMATS = {
  username: {
    holds: (text: string) => text !== '' && !/[\s/]/.test(text) && addressable(text),
    what: 'a username, without spaces or "/", and not "." or ".."',
  },
  path: {
    holds: (text: string) =>
      text.split('/').every((part) => part !== '' && part.trim() === part && addressable(part)),
    what: 'a path without empty parts, spaces around them, "." or ".."',
  },
  name: {
    holds: (text: string) => text !== '' && text.trim() === text && addressable(text),
    what: 'a name without spaces at either end, and not "." or ".."',
  },
  label: {
    holds: (text: string) =>
      text !== '' && text.trim() === text && !text.includes(',') && addressable(text),
    what: 'a name without commas or spaces at either end, and not "." or ".."',
  },
  color: {
    holds: (text: string) => normalizeColor(text) !== undefined,
    what: '"#RGB", "#RRGGBB" or a CSS color name that GitLab knows',
  },
  variable_key: {
    holds: (text: string) => /^\w{1,255}$/.test(text),
    what: 'a name of letters, digits and "_", of at most 255 characters',
  },
  env: {
    holds: (text: string) =>
      /^[A-Za-z_]\w*$/.test(text) && !TOKEN_VARIABLES.includes(text.toUpperCase()),
    what: `the name of an environment variable other than ${TOKEN_VARIABLES.join(' and ')}, which hold the token of Kitsuform`,
  },
  url: {
    holds: isWebhookUrl,
    what: 'an http or https URL without spaces and without a user or a password',
  },
  ssh_key: {
    holds: (text: string) => fingerprintOf(text) !== undefined,
    what: 'one public SSH key, as in a ".pub" file. Never write a private key in the policy',
  },
};

/** The names a map takes as keys. None may change the address of a request. */
const NAMES = { username: FORMATS.username, path: FORMATS.path };

/** Whether a text is a day of the calendar, as `YYYY-MM-DD`. */
function isDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const time = Date.parse(`${text}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(text);
}

/** A level, or `{ level, expires }` with a day that has not passed. */
function validateGrant(
  levels: readonly string[],
  value: unknown,
  path: readonly string[],
  today: string,
): Problem[] {
  const one = `one of ${levels.join(', ')}`;
  const wrong = (at: readonly string[], what: string): Problem => ({
    path: at,
    message: `${quote(at.join('.'))} must be ${what}`,
  });
  if (typeof value === 'string') {
    return levels.includes(value) ? [] : [wrong(path, `${one}, or a level and a date`)];
  }
  if (!isMapping(value)) return [wrong(path, `${one}, or a level and a date`)];
  const problems: Problem[] = [];
  for (const key of Object.keys(value)) {
    if (key === 'level' || key === 'expires') continue;
    const near = closest(key, ['level', 'expires']);
    const message = `unknown key ${quote(key)} in ${quote(path.join('.'))}. Did you mean "${near}"?`;
    problems.push({ path: [...path, key], message });
  }
  const { level, expires } = value;
  if (typeof level !== 'string' || !levels.includes(level)) {
    problems.push(wrong([...path, 'level'], one));
  }
  if (expires !== undefined) {
    if (typeof expires !== 'string' || !isDate(expires)) {
      problems.push(wrong([...path, 'expires'], 'a date written YYYY-MM-DD'));
    } else if (expires < today) {
      problems.push(wrong([...path, 'expires'], 'today or later'));
    }
  }
  return problems;
}

type AccessShape = Extract<Shape, { kind: 'access' }>;

const TARGETS = ['level', 'user', 'group'] as const;

/** One role where it is allowed, or a list with one role, user or group in each entry. */
function validateAccess(shape: AccessShape, value: unknown, path: readonly string[]): Problem[] {
  const name = quote(path.join('.'));
  const wrong = (at: readonly string[], message: string): Problem => ({ path: at, message });
  const roles = shape.levels.join(', ');
  if (shape.single && typeof value === 'string' && shape.levels.includes(value)) return [];
  if (!Array.isArray(value) || (value.length === 0 && !shape.empty)) {
    const alone = shape.single ? `one of ${roles}, or ` : '';
    return [wrong(path, `${name} must be ${alone}a list of roles, users and groups`)];
  }
  const fields: Record<string, Shape> = {
    level: { kind: 'choice', values: shape.levels },
    user: { kind: 'text', format: 'username' },
    group: { kind: 'text', format: 'path' },
    ...(shape.counted ? { required: { kind: 'integer', minimum: 1, maximum: 100 } } : {}),
  };
  const seen = new Set<string>();
  return value.flatMap((entry, index) => {
    const at = [...path, String(index)];
    const found = validate({ kind: 'object', fields }, entry, at);
    if (!isMapping(entry) || found.length > 0) return found;
    const targets = TARGETS.filter((key) => Object.hasOwn(entry, key));
    const where = quote(at.join('.'));
    if (targets.length !== 1) {
      return [wrong(at, `${where} needs exactly one of "level", "user" and "group"`)];
    }
    if (shape.counted && !Object.hasOwn(entry, 'required')) {
      return [wrong(at, `${where} needs "required"`)];
    }
    const claim = `${targets[0]}:${String(entry[targets[0]!]).toLowerCase()}`;
    const again = seen.has(claim);
    seen.add(claim);
    return again ? [wrong(at, `${name} names one of them twice`)] : [];
  });
}

type ListShape = Extract<Shape, { kind: 'list' }>;
type Entry = Readonly<Record<string, unknown>>;

/** What identifies the entries of a list, and which of them may not repeat. */
interface Identity {
  /** The first is required; an absent entry takes these and `state` only. */
  readonly keys: readonly string[];
  /** A key that stands in for the first one. An entry has exactly one of the two. */
  readonly alternative?: string;
  /** A key that would hold a secret, and the one to use instead. */
  readonly clear?: readonly [string, string];
  /** What one entry claims, so that no other may claim it too. */
  readonly claims: (entry: Entry) => readonly { key: string; claim: string; message: string }[];
}

const text = (value: unknown): value is string => typeof value === 'string';

const NAMED: Identity = {
  keys: ['name'],
  claims: (entry) =>
    ['name', 'renamed_from'].flatMap((key) => {
      const name = entry[key];
      return text(name) ? [{ key, claim: name, message: `names ${quote(name)} twice` }] : [];
    }),
};

const IDENTITIES: Readonly<Record<NonNullable<ListShape['entries']>, Identity>> = {
  approval_rule: {
    keys: ['name'],
    claims: ({ name, any }) => [
      ...(text(name)
        ? [{ key: 'name', claim: `name:${name}`, message: `names ${quote(name)} twice` }]
        : []),
      ...(any === true
        ? [{ key: 'any', claim: 'any', message: 'declares more than one rule with "any"' }]
        : []),
    ],
  },
  variable: {
    keys: ['key', 'environment'],
    clear: ['value', 'value_from'],
    claims: ({ key, environment = '*' }) => {
      if (!text(key) || !text(environment) || !FORMATS.variable_key.holds(key)) return [];
      const message = `declares ${quote(key)} twice for the environment ${quote(environment)}`;
      return [{ key: 'key', claim: `${key}@${environment}`, message }];
    },
  },
  /** Two webhooks with one URL are a difference the plan reports, not a broken file. */
  webhook: {
    keys: ['url'],
    alternative: 'url_from',
    clear: ['token', 'token_from'],
    claims: () => [],
  },
  deploy_key: {
    keys: ['key'],
    claims: ({ key }) => {
      const fingerprint = text(key) ? fingerprintOf(key) : undefined;
      if (fingerprint === undefined) return [];
      return [{ key: 'key', claim: fingerprint, message: 'lists one key twice' }];
    },
  },
};

const identityOf = ({ entries }: ListShape): Identity => (entries ? IDENTITIES[entries] : NAMED);

/** Check each entry of a list: its keys, and what its state requires. */
function validateEntries(
  shape: ListShape,
  entries: readonly unknown[],
  path: readonly string[],
): Problem[] {
  return entries.flatMap((entry, index) => {
    const at = [...path, String(index)];
    const { keys, alternative, clear } = identityOf(shape);
    const found = validate({ kind: 'object', fields: shape.fields }, entry, at);

    if (!isMapping(entry)) return found;
    const written = clear !== undefined && Object.hasOwn(entry, clear[0]);
    const problems = written ? found.filter(({ path }) => path.at(-1) !== clear[0]) : found;
    if (written) {
      const message = `${quote(at.join('.'))} must not hold "${clear[0]}": secrets are never written in the policy. Name the environment variable that holds it with "${clear[1]}"`;
      problems.push({ path: [...at, clear[0]], message });
    }
    const absent = entry['state'] === 'absent';
    const stands = alternative !== undefined && Object.hasOwn(entry, alternative);
    for (const key of [...keys.slice(0, 1), ...(absent ? [] : shape.needs)]) {
      if (Object.hasOwn(entry, key) || (key === keys[0] && stands)) continue;
      const other = key === keys[0] && alternative !== undefined ? ` or "${alternative}"` : '';
      problems.push({ path: at, message: `${quote(at.join('.'))} needs "${key}"${other}` });
    }
    if (stands && Object.hasOwn(entry, keys[0]!)) {
      const message = `${quote(at.join('.'))} takes only one of "${keys[0]}" and "${alternative}"`;
      problems.push({ path: [...at, alternative], message });
    }
    const taken = alternative === undefined ? keys : [...keys, alternative];
    const extra = Object.keys(entry).filter((key) => !taken.includes(key) && key !== 'state');
    if (absent && extra.length > 0) {
      const only =
        alternative === undefined
          ? keys.map((key) => `"${key}"`).join(' and ')
          : `"${keys[0]}" or "${alternative}"`;
      const message = `${quote(at.join('.'))} is "state: absent", so it takes only ${only}`;
      problems.push({ path: at, message });
    }
    if (entry['any'] === true && ('users' in entry || 'groups' in entry)) {
      const message = `${quote(at.join('.'))} is the rule of "any" user, so it takes no "users" or "groups"`;
      problems.push({ path: at, message });
    }
    if (entry['hidden'] === true && entry['masked'] === false) {
      problems.push({ path: at, message: `${quote(at.join('.'))} is hidden, so it is masked` });
    }
    return problems;
  });
}

/** Two entries about one thing. */
function repeated(
  shape: ListShape,
  entries: readonly unknown[],
  path: readonly string[],
): Problem[] {
  const seen = new Set<string>();
  const { claims } = identityOf(shape);
  return entries.flatMap((entry, index) => {
    if (!isMapping(entry)) return [];
    return claims(entry).flatMap(({ key, claim, message }) => {
      const again = seen.has(claim);
      seen.add(claim);
      if (!again) return [];
      const at = [...path, String(index), key];
      return [{ path: at, message: `${quote(path.join('.'))} ${message}` }];
    });
  });
}

function textRule(minimum?: number, maximum?: number): string {
  if (maximum !== undefined) return `text of at most ${maximum} characters`;
  return minimum ? 'non-empty text' : 'text';
}

/** The known name that needs the fewest edits to become the unknown one. */
export function closest(word: string, known: readonly string[]): string {
  let best = '';
  let score = Infinity;
  for (const candidate of known) {
    const edits = distance(word.toLowerCase(), candidate);
    if (edits < score) [best, score] = [candidate, edits];
  }
  return best;
}

function distance(left: string, right: string): number {
  let row = Array.from({ length: right.length + 1 }, (_, at) => at);
  for (let i = 1; i <= left.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= right.length; j += 1) {
      const same = left[i - 1] === right[j - 1] ? 0 : 1;
      next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + same);
    }
    row = next;
  }
  return row[right.length]!;
}
