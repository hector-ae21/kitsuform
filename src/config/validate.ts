/** Checking parsed data against the shape of the file. */

import { quote } from '../report/format.js';
import { normalizeColor } from '../resources/labels/colors.js';
import type { Shape } from '../types/index.js';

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
      return [...validateEntries(shape, value, path), ...repeatedNames(value, path)];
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
    case 'texts':
      return expect(
        Array.isArray(value) && value.every((item) => typeof item === 'string' && item !== ''),
        'a list of texts. Write numbers and true or false in quotes',
      );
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
};

/** The names a map takes as keys. None may change the address of a request. */
const NAMES = {
  username: {
    holds: (text: string) => !/[\s/]/.test(text) && addressable(text),
    what: 'a username, without spaces or "/", and not "." or ".."',
  },
  path: {
    holds: (text: string) =>
      text.split('/').every((part) => part !== '' && part.trim() === part && addressable(part)),
    what: 'a path without empty parts, spaces around them, "." or ".."',
  },
};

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

type ListShape = Extract<Shape, { kind: 'list' }>;

/** Check each entry of a list: its keys, and what its state requires. */
function validateEntries(
  shape: ListShape,
  entries: readonly unknown[],
  path: readonly string[],
): Problem[] {
  return entries.flatMap((entry, index) => {
    const at = [...path, String(index)];
    const problems = validate({ kind: 'object', fields: shape.fields }, entry, at);

    if (!isMapping(entry)) return problems;
    const absent = entry['state'] === 'absent';
    for (const key of ['name', ...(absent ? [] : shape.needs)]) {
      if (Object.hasOwn(entry, key)) continue;
      problems.push({ path: at, message: `${quote(at.join('.'))} needs "${key}"` });
    }
    const extra = Object.keys(entry).filter((key) => key !== 'name' && key !== 'state');
    if (absent && extra.length > 0) {
      const message = `${quote(at.join('.'))} is "state: absent", so it takes only "name"`;
      problems.push({ path: at, message });
    }
    return problems;
  });
}

/** Two entries about one thing, by name or by former name. */
function repeatedNames(entries: readonly unknown[], path: readonly string[]): Problem[] {
  const seen = new Set<unknown>();
  return entries.flatMap((entry, index) => {
    if (!isMapping(entry)) return [];
    return ['name', 'renamed_from'].flatMap((key) => {
      const name = entry[key];
      if (typeof name !== 'string') return [];
      const repeated = seen.has(name);
      seen.add(name);
      if (!repeated) return [];
      const at = [...path, String(index), key];
      return [{ path: at, message: `${quote(path.join('.'))} names ${quote(name)} twice` }];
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
