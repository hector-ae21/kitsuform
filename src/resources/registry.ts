/**
 * The families of resources a plan covers, in the order they are applied in a
 * project. A new one is added to this list.
 */

import type { ResourceAdapter } from '../types/index.js';
import { labelsAdapter } from './labels/adapter.js';
import { protectedBranchesAdapter } from './protected-branches/adapter.js';
import { protectedTagsAdapter } from './protected-tags/adapter.js';
import { settingsAdapter } from './settings/adapter.js';

/**
 * Create the adapters of one run. Each is only ever given the state and the
 * data it produced itself, so the list holds them without those types.
 */
export function createAdapters(): readonly ResourceAdapter<unknown>[] {
  return [
    settingsAdapter(),
    protectedBranchesAdapter(),
    protectedTagsAdapter(),
    labelsAdapter(),
  ] as ResourceAdapter<unknown>[];
}
