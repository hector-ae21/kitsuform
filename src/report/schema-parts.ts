/** What the published schemas share. */

/** A JSON schema, or a part of one. */
export type Schema = Record<string, unknown>;

export const text: Schema = { type: 'string' };
export const integer: Schema = { type: 'integer' };

/** An object that takes the given properties and no other. */
export function object(properties: Schema, optional: readonly string[] = []): Schema {
  return {
    type: 'object',
    additionalProperties: false,
    required: Object.keys(properties).filter((key) => !optional.includes(key)),
    properties,
  };
}

export function list(items: Schema): Schema {
  return { type: 'array', items };
}

/** One change, in a report and in a saved plan. */
export const change: Schema = object({
  id: text,
  group: text,
  project: text,
  projectId: integer,
  key: text,
  action: { enum: ['create', 'update', 'delete'] },
  from: {},
  to: {},
  risk: { enum: ['normal', 'sensitive', 'destructive'] },
});

/** What identifies a difference. */
export const address = { id: text, group: text, project: text, key: text };

/** One difference that is not applied, in a report and in a saved plan. */
export const blocked: Schema = object({
  ...address,
  to: {},
  code: {
    enum: [
      'unavailable.setting',
      'conflict.visibility',
      'conflict.access-levels',
      'conflict.inherited',
      'incomplete.rule',
      'unknown.deploy-key',
    ],
  },
  reason: text,
});
