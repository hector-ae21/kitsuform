/** The families of resources a plan covers. A new one is added to this list. */

import type { ResourceAdapter } from '../types/index.js';
import { settingsAdapter } from './settings/adapter.js';

/**
 * Create the adapters of one run. Each is only ever given the state it read
 * itself, so the list holds them without their state type.
 */
export function createAdapters(): readonly ResourceAdapter<unknown>[] {
  return [settingsAdapter() as ResourceAdapter<unknown>];
}
