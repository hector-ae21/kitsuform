/** Checking data against the parts of JSON Schema the published schemas use. */

/** The keywords understood. */
export interface Schema {
  readonly type?: string | readonly string[];
  readonly const?: unknown;
  readonly enum?: readonly unknown[];
  readonly required?: readonly string[];
  readonly properties?: Readonly<Record<string, Schema>>;
  readonly additionalProperties?: boolean;
  readonly items?: Schema;
  readonly pattern?: string;
}

function typeOf(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return Number.isInteger(value) ? 'integer' : typeof value;
}

/**
 * Where a value first departs from a schema, as a path of keys, or `undefined`
 * when it conforms.
 */
export function firstProblem(schema: Schema, value: unknown, path = '$'): string | undefined {
  if (schema.const !== undefined && value !== schema.const) return path;
  if (schema.enum && !schema.enum.includes(value)) return path;
  if (schema.type !== undefined && !([schema.type].flat() as string[]).includes(typeOf(value))) {
    return path;
  }
  if (schema.pattern && !new RegExp(schema.pattern).test(String(value))) return path;
  if (Array.isArray(value)) {
    for (const [index, item] of value.entries()) {
      const found = schema.items && firstProblem(schema.items, item, `${path}[${index}]`);
      if (found) return found;
    }
    return undefined;
  }
  if (typeof value !== 'object' || value === null) return undefined;
  const fields = schema.properties ?? {};
  const missing = schema.required?.find((key) => !Object.hasOwn(value, key));
  if (missing) return `${path}.${missing}`;
  for (const [key, held] of Object.entries(value)) {
    const field = Object.hasOwn(fields, key) ? fields[key] : undefined;
    if (!field && schema.additionalProperties === false) return path;
    const found = field && firstProblem(field, held, `${path}.${key}`);
    if (found) return found;
  }
  return undefined;
}
