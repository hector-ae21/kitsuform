/** Describing a difference of one project. */

import type { Action, Blocked, BlockedCode, Change, Risk, Target } from '../types/index.js';

function address({ group, project }: Target, key: string) {
  return { id: `${project.fullPath}#${key}`, group, project: project.fullPath, key };
}

/** A change to one resource of a project. */
export function changeOf(
  target: Target,
  key: string,
  action: Action,
  from: unknown,
  to: unknown,
  risk: Risk = 'normal',
): Change {
  return { ...address(target, key), projectId: target.project.id, action, from, to, risk };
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
