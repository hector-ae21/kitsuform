/** Describing a difference of one group or project. */

import type { Action, Blocked, BlockedCode, Change, Risk, Target } from '../types/index.js';

function address({ group, kind, resource }: Target, key: string) {
  return { id: `${resource.fullPath}#${key}`, group, kind, path: resource.fullPath, key };
}

/** A change to one resource of a group or project. */
export function changeOf(
  target: Target,
  key: string,
  action: Action,
  from: unknown,
  to: unknown,
  risk: Risk = 'normal',
  note?: string,
): Change {
  return {
    ...address(target, key),
    targetId: target.resource.id,
    action,
    from,
    to,
    risk,
    ...(note === undefined ? {} : { note }),
  };
}

/** A difference that will not be applied. */
export function blockedOf(
  target: Target,
  key: string,
  to: unknown,
  code: BlockedCode,
  reason: string,
): Blocked {
  return { ...address(target, key), to, code, reason };
}
