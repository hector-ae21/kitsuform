/** Levels and expiry dates, which members and shared groups have alike. */

import { MEMBER_LEVELS } from '../config/shape.js';
import type { Grant } from '../types/index.js';

/** Access as GitLab holds it, or as it should be. */
export interface Access {
  readonly level: number;
  /** `YYYY-MM-DD`, or `null` when it does not expire. */
  readonly expires: string | null;
}

export const accessOf = ({ level, expires }: Grant): Access => ({
  level: MEMBER_LEVELS[level],
  expires: expires ?? null,
});

export const readAccess = (level: unknown, expires: unknown): Access => ({
  level: Number(level),
  expires: typeof expires === 'string' && expires !== '' ? expires.slice(0, 10) : null,
});

export const sameAccess = (left: Access, right: Access): boolean =>
  left.level === right.level && left.expires === right.expires;

/** Access in the words of the policy file. */
export function formOf({ level, expires }: Access): Record<string, unknown> {
  const name = Object.entries(MEMBER_LEVELS).find(([, number]) => number === level)?.[0];
  return { level: name ?? `level ${level}`, ...(expires === null ? {} : { expires }) };
}

/** Whether access grows: a higher level, a later end, or the level of an owner. */
export function widens(before: Access | undefined, after: Access): boolean {
  if (!before || after.level > before.level || after.level === MEMBER_LEVELS.owner) return true;
  return before.expires !== null && (after.expires === null || after.expires > before.expires);
}

/** The full paths of the groups above a group or project, from the top. */
export function ancestorsOf(fullPath: string): string[] {
  const parts = fullPath.split('/').slice(0, -1);
  return parts.map((_, at) => parts.slice(0, at + 1).join('/'));
}
