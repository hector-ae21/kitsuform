/** Removing secrets from a report without touching what a program reads in it. */

import { redact } from './format.js';

/** Fields that hold a word of Kitsuform, a version, a date, an id or a digest. */
const FIXED = new Set([
  'action',
  'code',
  'command',
  'configDigest',
  'createdAt',
  'edition',
  'expiresAt',
  'identity',
  'kind',
  'kitsuformVersion',
  'risk',
  'sha256',
  'status',
]);

/** Fields whose whole content comes from GitLab or the policy. */
const VALUES = new Set(['from', 'to', 'value']);

/**
 * A copy of a report with every secret removed from its free texts. An `id`
 * that held a secret stays different from the other ids.
 *
 * @param secrets - Every secret of the run, the token included.
 */
export function concealIn<T>(report: T, secrets: readonly (string | undefined)[]): T {
  const ids = new Map<string, string>();
  const taken = new Set<string>();

  const idOf = (id: string): string => {
    let shown = ids.get(id);
    if (shown !== undefined) return shown;
    const clean = redact(id, secrets);
    shown = clean;
    for (let at = 2; taken.has(shown); at += 1) shown = `${clean}~${at}`;
    ids.set(id, shown);
    taken.add(shown);
    return shown;
  };

  const walk = (value: unknown, inside: boolean): unknown => {
    if (typeof value === 'string') return redact(value, secrets);
    if (Array.isArray(value)) return value.map((item) => walk(item, inside));
    if (typeof value !== 'object' || value === null) return value;
    /** A skipped project, whose reason is a word of Kitsuform and not a text. */
    const skipped =
      !inside &&
      Object.hasOwn(value, 'path') &&
      Object.hasOwn(value, 'reason') &&
      !Object.hasOwn(value, 'id');
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => {
        if (!inside && (FIXED.has(key) || (skipped && key === 'reason'))) return [key, item];
        if (!inside && key === 'id' && typeof item === 'string') return [key, idOf(item)];
        return [key, walk(item, inside || VALUES.has(key))];
      }),
    );
  };

  return walk(report, false) as T;
}
