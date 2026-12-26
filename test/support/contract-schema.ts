/** Comparing two published JSON schemas, over the keywords they use. */

export type Schema = Record<string, unknown>;

/**
 * `writer` is for what people write: all that was accepted stays accepted.
 * `reader` is for what programs read: all that was announced stays there, and
 * no value of a new type or of a closed list appears.
 */
export type Direction = 'writer' | 'reader';

const ANNOTATIONS = ['$schema', 'title', 'description'];
const EXACT = ['pattern', 'not', 'oneOf'];
const LOWER = ['minimum', 'minLength', 'minItems'];
const UPPER = ['maximum', 'maxLength'];
const KNOWN = [
  ...ANNOTATIONS,
  ...EXACT,
  ...LOWER,
  ...UPPER,
  'type',
  'const',
  'enum',
  'properties',
  'additionalProperties',
  'required',
  'items',
  'anyOf',
];

const alternatives = (schema: Schema): Schema[] =>
  (schema['anyOf'] as Schema[] | undefined) ?? [schema];

const valuesOf = (schema: Schema): unknown[] | undefined =>
  'const' in schema ? [schema['const']] : (schema['enum'] as unknown[] | undefined);

const typeName = (value: unknown): string => (value === null ? 'null' : typeof value);

function typesOf(schema: Schema): string[] {
  if (schema['type'] !== undefined) return [schema['type'] as string | string[]].flat();
  const values = valuesOf(schema);
  if (values) return [...new Set(values.map(typeName))];
  return schema['anyOf'] ? alternatives(schema).flatMap(typesOf) : [];
}

const covers = (types: readonly string[], type: string): boolean =>
  types.includes(type) || (type === 'integer' && types.includes('number'));

/**
 * Every way `current` breaks what `recorded` promised, as `place: reason`.
 *
 * @param key - Name of the property compared; `code` holds a list that may grow.
 */
export function compareSchemas(
  recorded: Schema,
  current: Schema,
  direction: Direction,
  place = '$',
  key = '',
): string[] {
  const found: string[] = [];
  const report = (reason: string): void => void found.push(`${place}: ${reason}`);
  for (const keyword of Object.keys(current).concat(Object.keys(recorded))) {
    if (!KNOWN.includes(keyword)) report(`the keyword "${keyword}" is not compared`);
  }
  const writer = direction === 'writer';

  if (recorded['anyOf'] || current['anyOf']) {
    for (const [at, before] of alternatives(recorded).entries()) {
      const results = alternatives(current).map((after) =>
        compareSchemas(before, after, direction, `${place}|${at}`, key),
      );
      found.push(...results.reduce((best, next) => (next.length < best.length ? next : best)));
    }
    if (!writer) {
      const announced = typesOf(recorded);
      for (const type of typesOf(current)) {
        if (!covers(announced, type)) report(`the type ${type} is new to a reader`);
      }
    }
    return found;
  }

  const [from, to] = writer ? [recorded, current] : [current, recorded];
  const wide = typesOf(to);
  if (wide.length > 0) {
    const narrow = typesOf(from);
    if (narrow.length === 0) report('any type is now possible or required');
    for (const type of narrow) {
      if (!covers(wide, type)) report(`the type ${type} is ${writer ? 'refused' : 'new'}`);
    }
  }
  const allowed = valuesOf(to);
  if (allowed && !(key === 'code' && !writer)) {
    const produced = valuesOf(from);
    if (!produced) report('a list of values no longer holds what it did');
    for (const value of produced ?? []) {
      if (!allowed.includes(value)) {
        report(`the value ${JSON.stringify(value)} is ${writer ? 'refused' : 'new'}`);
      }
    }
  }

  for (const keyword of EXACT) {
    const [kept, needed] = writer ? [current, recorded] : [recorded, current];
    if (kept[keyword] === undefined) continue;
    if (JSON.stringify(kept[keyword]) !== JSON.stringify(needed[keyword])) {
      report(`the constraint "${keyword}" changed`);
    }
  }
  for (const keyword of [...LOWER, ...UPPER]) {
    const tight = to[keyword] as number | undefined;
    if (tight === undefined) continue;
    const held = from[keyword] as number | undefined;
    const sign = LOWER.includes(keyword) ? 1 : -1;
    if (held === undefined || sign * held < sign * tight) report(`the "${keyword}" changed`);
  }

  const before = (recorded['properties'] ?? {}) as Record<string, Schema>;
  const after = (current['properties'] ?? {}) as Record<string, Schema>;
  const extra = current['additionalProperties'];
  for (const [name, schema] of Object.entries(before)) {
    const now = after[name] ?? (typeof extra === 'object' ? (extra as Schema) : undefined);
    if (now) {
      found.push(...compareSchemas(schema, now, direction, `${place}.${name}`, name));
    } else report(`the property "${name}" is removed`);
  }
  const held = recorded['additionalProperties'];
  if (typeof held === 'object' && typeof extra === 'object') {
    found.push(
      ...compareSchemas(held as Schema, extra as Schema, direction, `${place}.*`, 'values'),
    );
  } else if (writer && held !== false && extra === false) {
    report('further properties are now refused');
  }

  const needs = (schema: Schema): string[] => (schema['required'] ?? []) as string[];
  const [asked, given] = writer ? [current, recorded] : [recorded, current];
  for (const name of needs(asked)) {
    if (!needs(given).includes(name)) {
      report(`"${name}" is ${writer ? 'now required' : 'no longer always there'}`);
    }
  }

  if (recorded['items'] || current['items']) {
    found.push(
      ...compareSchemas(
        (recorded['items'] ?? {}) as Schema,
        (current['items'] ?? {}) as Schema,
        direction,
        `${place}[]`,
        key,
      ),
    );
  }
  return found;
}
