/** The JSON schema of the document that `--format json` prints. */

import {
  address,
  blocked,
  change,
  integer,
  list,
  object,
  targetKind,
  text,
  savedChange,
} from './schema-parts.js';
import type { Schema } from './schema-parts.js';

const count: Schema = { type: 'integer', minimum: 0 };
const exitCode: Schema = { enum: [0, 1, 2, 3, 4, 5] };

function results(): Schema[] {
  const coverage = {
    errors: list(object({ kind: targetKind, path: text, code: text, message: text })),
    skipped: list(
      object({ path: text, reason: { enum: ['archived', 'pending-deletion', 'unmanaged'] } }),
    ),
    scanned: count,
    excluded: count,
  };
  const plan = object({
    changes: list(change),
    blocked: list(blocked),
    ignoredBots: count,
    ...coverage,
  });
  const outcome = object(
    { ...address, status: { enum: ['applied', 'failed', 'blocked'] }, code: text, reason: text },
    ['code', 'reason'],
  );
  const applied = object({ outcomes: list(outcome), ignoredBots: count, ...coverage });
  const finding = object({
    path: text,
    code: { enum: ['require_description', 'require_topics', 'require_type', 'max_topics'] },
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
  const policy = object(
    {
      kind: targetKind,
      path: text,
      group: text,
      type: text,
      managed: { type: 'boolean' },
      entries: list(object({ key: text, value: {}, layer: text, at: text })),
    },
    ['type'],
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
    policy,
    error: failure,
    warnings: list(object({ code: text, message: text })),
  };
  return {
    $schema: 'http://json-schema.org/draft-07/schema#',
    title: 'Kitsuform report',
    ...object(document, ['instance', 'policy', 'error']),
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
    selectors: object(
      { groups: list(text), project: text, type: text, rotateSecrets: { type: 'boolean' } },
      ['project', 'type', 'rotateSecrets'],
    ),
    groups: list(
      object({ path: text, id: integer, changes: list(savedChange), blocked: list(blocked) }),
    ),
  };
  return {
    $schema: 'http://json-schema.org/draft-07/schema#',
    title: 'Kitsuform saved plan',
    ...object(document),
  };
}
