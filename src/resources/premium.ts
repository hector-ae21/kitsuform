/** What families of a paid tier share when GitLab does not offer them. */

import { GitLabError } from '../gitlab/errors.js';
import { printable } from '../report/format.js';
import type { Instance } from '../types/index.js';

/** `undefined` when GitLab refuses or does not have the endpoint of a project that exists. */
export async function unlessUnoffered<Item>(read: () => Promise<Item>): Promise<Item | undefined> {
  try {
    return await read();
  } catch (error) {
    const unoffered =
      error instanceof GitLabError && ['forbidden', 'not-found'].includes(error.kind);
    if (unoffered) return undefined;
    throw error;
  }
}

const PAID = ['premium', 'ultimate'];

/**
 * Whether an instance that is not known to be Community Edition says it has no
 * license, so that what its paid tiers have is missing whatever GitLab answers
 * when asked for it.
 */
export function isUnlicensed({ edition, tier }: Instance): boolean {
  return edition !== 'CE' && tier?.toLowerCase() === 'free';
}

/** Why a family is blocked, telling a missing tier from a role that may be too low. */
export function unofferedReason(what: string, instance: Instance): string {
  const { edition, tier } = instance;
  if (tier !== undefined && PAID.includes(tier.toLowerCase())) {
    return `GitLab refused the ${what}, which this instance (${printable(tier)}) offers. The role of the token may be too low (use Maintainer), or the feature is off in the project.`;
  }
  if (isUnlicensed(instance)) {
    return `The ${what} need GitLab Premium, and this instance has no license (plan "free").`;
  }
  const running = edition === 'CE' ? ' This instance runs Community Edition.' : '';
  return `The ${what} need GitLab Premium.${running} With it, the role of the token may be too low (use Maintainer).`;
}
