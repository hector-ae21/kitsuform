/** The JSON schema of the document that `--format json` prints. */

type Schema = Record<string, unknown>;

const text: Schema = { type: 'string' };
const count: Schema = { type: 'integer', minimum: 0 };
const exitCode: Schema = { enum: [0, 1, 2, 3, 4, 5] };

function object(properties: Schema, optional: readonly string[] = []): Schema {
  return {
    type: 'object',
    additionalProperties: false,
    required: Object.keys(properties).filter((key) => !optional.includes(key)),
    properties,
  };
}

function list(items: Schema): Schema {
  return { type: 'array', items };
}

/** The published schema of the report. */
export function outputSchema(): Schema {
  const failure = object({ code: text, message: text });
  const address = { id: text, group: text, project: text, key: text };
  const coverage = {
    errors: list(object({ project: text, code: text, message: text })),
    skipped: list(
      object({ project: text, reason: { enum: ['archived', 'pending-deletion', 'unmanaged'] } }),
    ),
    scanned: count,
    excluded: count,
  };
  const plan = object({
    changes: list(
      object({ ...address, from: {}, to: {}, risk: { enum: ['normal', 'sensitive'] } }),
    ),
    blocked: list(
      object({
        ...address,
        to: {},
        code: { enum: ['unavailable.setting', 'conflict.visibility'] },
        reason: text,
      }),
    ),
    ...coverage,
  });
  const audit = object({
    findings: list(
      object({
        project: text,
        rule: { enum: ['require_description', 'require_topics', 'require_type', 'max_topics'] },
        message: text,
      }),
    ),
    ...coverage,
  });
  const validation = object({ types: list(text), projects: list(text) });
  const instance = object(
    {
      version: text,
      edition: { enum: ['CE', 'EE', 'unknown'] },
      tier: text,
      token: object({
        kind: { enum: ['personal', 'project', 'group', 'bot', 'unknown'] },
        name: text,
        scopes: list(text),
        expiresAt: { type: ['string', 'null'] },
      }),
    },
    ['tier'],
  );
  const group = object(
    {
      group: text,
      exitCode,
      result: { anyOf: [plan, audit, validation] },
      error: failure,
    },
    ['result', 'error'],
  );
  const document = {
    schemaVersion: { const: 1 },
    kitsuformVersion: text,
    command: text,
    host: { type: ['string', 'null'] },
    exitCode,
    groups: list(group),
    instance,
    error: failure,
  };
  return {
    $schema: 'http://json-schema.org/draft-07/schema#',
    title: 'Kitsuform report',
    ...object(document, ['instance', 'error']),
  };
}
