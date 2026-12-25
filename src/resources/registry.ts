/**
 * The families of resources a plan covers, in the order they are applied in a
 * group or project. A new one is added to these lists.
 */

import type { ResourceAdapter, TargetKind } from '../types/index.js';
import { groupSettingsAdapter } from './group-settings/adapter.js';
import { labelsAdapter } from './labels/adapter.js';
import { membersAdapter } from './members/adapter.js';
import { protectedBranchesAdapter } from './protected-branches/adapter.js';
import { protectedTagsAdapter } from './protected-tags/adapter.js';
import { settingsAdapter } from './settings/adapter.js';
import { sharesAdapter } from './shares/adapter.js';

/**
 * Create the adapters of one run. Each is only ever given the state and the
 * data it produced itself, so the lists hold them without those types.
 *
 * @param selfId - The user of the token, whose own access is never changed.
 */
export function createAdapters(
  selfId: number,
): Readonly<Record<TargetKind, readonly ResourceAdapter<unknown>[]>> {
  const members = membersAdapter(selfId);
  const shares = sharesAdapter(selfId);
  return {
    group: [groupSettingsAdapter(), members, shares] as ResourceAdapter<unknown>[],
    project: [
      settingsAdapter(),
      protectedBranchesAdapter(),
      protectedTagsAdapter(),
      labelsAdapter(),
      members,
      shares,
    ] as ResourceAdapter<unknown>[],
  };
}
