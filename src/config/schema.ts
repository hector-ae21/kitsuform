/** The JSON schema of the policy file, derived from its shape. */

import type { Shape } from '../types/index.js';
import { FILE_SHAPE } from './shape.js';

/** The published schema of the policy file. */
export function configSchema(): Record<string, unknown> {
  return {
    $schema: 'http://json-schema.org/draft-07/schema#',
    title: 'Kitsuform policy file',
    ...schemaOf(FILE_SHAPE),
    required: ['version'],
  };
}

function schemaOf(shape: Shape): Record<string, unknown> {
  const described = shape.doc ? { description: shape.doc } : {};
  const nullable = (schema: Record<string, unknown>): Record<string, unknown> =>
    shape.nullable
      ? { ...described, anyOf: [schema, { type: 'null' }] }
      : { ...described, ...schema };
  switch (shape.kind) {
    case 'const':
      return nullable({ const: shape.value });
    case 'text':
      return nullable({
        type: 'string',
        ...(shape.minLength === undefined ? {} : { minLength: shape.minLength }),
        ...(shape.maxLength === undefined ? {} : { maxLength: shape.maxLength }),
        ...(shape.format === 'name' || shape.format === 'label'
          ? { not: { enum: ['.', '..'] } }
          : {}),
      });
    case 'boolean':
      return nullable({ type: 'boolean' });
    case 'integer':
      return nullable({ type: 'integer', minimum: shape.minimum, maximum: shape.maximum });
    case 'choice':
      return nullable({ enum: shape.values });
    case 'texts':
      return nullable({
        type: 'array',
        items: shape.values ? { enum: shape.values } : { type: 'string', minLength: 1 },
      });
    case 'access': {
      const entry = {
        type: 'object',
        additionalProperties: false,
        properties: {
          level: { enum: shape.levels },
          user: { type: 'string', minLength: 1 },
          group: { type: 'string', minLength: 1 },
          ...(shape.counted ? { required: { type: 'integer', minimum: 1, maximum: 100 } } : {}),
        },
        oneOf: [{ required: ['level'] }, { required: ['user'] }, { required: ['group'] }],
        ...(shape.counted ? { required: ['required'] } : {}),
      };
      const list = { type: 'array', items: entry, ...(shape.empty ? {} : { minItems: 1 }) };
      return nullable(shape.single ? { anyOf: [{ enum: shape.levels }, list] } : list);
    }
    case 'branches':
      return nullable({
        anyOf: [
          { const: 'all protected' },
          { type: 'array', items: { type: 'string', minLength: 1 } },
        ],
      });
    case 'grant':
      return nullable({
        anyOf: [
          { enum: shape.levels },
          {
            type: 'object',
            additionalProperties: false,
            required: ['level'],
            properties: {
              level: { enum: shape.levels },
              expires: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
            },
          },
        ],
      });
    case 'list':
      return nullable({
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          /** A webhook has `url` or `url_from`, which the loader checks. */
          ...(shape.entries === 'webhook'
            ? {}
            : {
                required: [
                  shape.entries === undefined || shape.entries === 'approval_rule' ? 'name' : 'key',
                ],
              }),
          properties: Object.fromEntries(
            Object.entries(shape.fields).map(([key, field]) => [key, schemaOf(field)]),
          ),
        },
      });
    case 'object':
      return nullable({
        type: 'object',
        additionalProperties: false,
        properties: Object.fromEntries(
          Object.entries(shape.fields).map(([key, field]) => [key, schemaOf(field)]),
        ),
      });
    case 'map':
      return nullable({ type: 'object', additionalProperties: schemaOf(shape.values) });
  }
}
