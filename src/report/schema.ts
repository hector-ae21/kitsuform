/** The JSON schema of the document that `--format json` prints. */

import { change, integer, list, object, text } from './schema-parts.js';
import type { Schema } from './schema-parts.js';

const count: Schema = { type: 'integer', minimum: 0 };
const exitCode: Schema = { enum: [0, 1, 2, 3, 4, 5] };
const address = { id: text, group: text, project: text, key: text };

function results(): Schema[] {
  const coverage = {
    errors: list(object({ project: text, code: text, message: text })),
    skipped: list(
      object({ project: text, reason: { enum: ['archived', 'pending-deletion', 'unmanaged'] } }),
    ),
    scanned: count,
    excluded: count,
  };
  const blocked = object({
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
  const plan = object({ changes: list(change), blocked: list(blocked), ...coverage });
  const outcome = object(
    { ...address, status: { enum: ['applied', 'failed', 'blocked'] }, code: text, reason: text },
    ['code', 'reason'],
  );
  const applied = object({ outcomes: list(outcome), ...coverage });
  const finding = object({
    project: text,
    rule: { enum: ['require_description', 'require_topics', 'require_type', 'max_topics'] },
    message: text,
  });
  const audit = object({ findings: list(finding), ...coverage });
  const validation = object({ types: list(text), projects: list(text) });
  return [plan, applied, audit, validation];
}

/** The published schema of the report. */
export function outputSchema(): Schema {
  const failure = object({ code: text, message: text });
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
  const group = object({ group: text, exitCode, result: { anyOf: results() }, error: failure }, [
    'result',
    'error',
  ]);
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

/** The published schema of a saved plan. */
export function planSchema(): Schema {
  const digest = { type: 'string', pattern: '^[0-9a-f]{64}$' };
  const document = {
    schemaVersion: { const: 1 },
    kitsuformVersion: text,
    host: text,
    userId: integer,
    createdAt: text,
    expiresAt: text,
    configDigest: digest,
    sources: list(object({ file: text, sha256: digest })),
    selectors: object({ groups: list(text), project: text, type: text }, ['project', 'type']),
    groups: list(object({ path: text, id: integer, changes: list(change) })),
  };
  return {
    $schema: 'http://json-schema.org/draft-07/schema#',
    title: 'Kitsuform saved plan',
    ...object(document),
  };
}
