/** Checking parsed data against the shape of the file. */

import { quote } from '../report/format.js';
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
export function validate(shape: Shape, value: unknown, path: readonly string[] = []): Problem[] {
  if (value === null && shape.nullable) return [];
  const name = path.length === 0 ? 'the file' : quote(path.join('.'));
  const expect = (holds: boolean, what: string): Problem[] =>
    holds ? [] : [{ path, message: `${name} must be ${what}` }];

  switch (shape.kind) {
    case 'const':
      return expect(value === shape.value, String(shape.value));
    case 'text':
      return expect(
        typeof value === 'string' &&
          [...value].length >= (shape.minLength ?? 0) &&
          [...value].length <= (shape.maxLength ?? Infinity),
        textRule(shape.minLength, shape.maxLength),
      );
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
        if (field) return validate(field, held, [...path, key]);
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
        const problems = validate(shape.values, held, at);
        if (key === '' || key.startsWith('/') || key.endsWith('/')) {
          const message = `${quote(at.join('.'))} needs a name without "/" at either end`;
          problems.push({ path: at, message });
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
