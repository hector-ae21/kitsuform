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

export const targetKind: Schema = { enum: ['group', 'project'] };

/** What identifies a difference. */
export const address = { id: text, group: text, kind: targetKind, path: text, key: text };

const changeProperties: Schema = {
  ...address,
  targetId: integer,
  subjectId: integer,
  action: { enum: ['create', 'update', 'delete'] },
  from: {},
  to: {},
  risk: { enum: ['normal', 'sensitive', 'destructive'] },
  note: text,
};

/** One change in a report. */
export const change: Schema = object(changeProperties, ['note', 'subjectId']);

/** One change in a saved plan, which also keeps the ids of those it names. */
export const savedChange: Schema = object({ ...changeProperties, identity: list(text) }, [
  'note',
  'subjectId',
  'identity',
]);

/** One difference that is not applied, in a report and in a saved plan. */
export const blocked: Schema = object({
  ...address,
  to: {},
  code: {
    enum: [
      'unavailable.setting',
      'conflict.visibility',
      'conflict.access-levels',
      'conflict.rule-type',
      'conflict.not-member',
      'unknown.branch',
      'conflict.inherited',
      'conflict.self',
      'conflict.last-owner',
      'conflict.own-group',
      'conflict.sharing-locked',
      'incomplete.rule',
      'unknown.deploy-key',
      'missing.value',
      'conflict.hidden',
      'conflict.masked',
      'conflict.duplicate',
      'conflict.shared-title',
      'unknown.user',
      'unknown.group',
    ],
  },
  reason: text,
});
