/** Building the plan of every selected group. */

import { checkHostStatements } from '../gitlab/address.js';
import { createAdapters } from '../resources/registry.js';
import type { Blocked, Change, GroupOutcome, PlanResult, RunOptions } from '../types/index.js';
import { openSession } from './session.js';
import { walkGroups } from './walk.js';

/** One line of a plan. */
type Item = { readonly change: Change } | { readonly blocked: Blocked };

/** The plans of the groups, and where they were read from. */
export interface GroupPlans {
  readonly host: string;
  readonly groups: GroupOutcome<PlanResult>[];
  /** Warnings for the person running it. */
  readonly notes: readonly string[];
}

/**
 * Compare every selected project with the policy. Only reads.
 *
 * @throws KitsuformError or GitLabError when nothing can be compared at all.
 */
export async function planGroups(options: RunOptions): Promise<GroupPlans> {
  const { config } = options;
  const { host, reader, instance, notes } = await openSession(options, (address) =>
    checkHostStatements(config.hosts, address),
  );
  const adapters = createAdapters();
  const groups = await walkGroups<Item, PlanResult>(
    reader,
    config,
    options,
    async (_group, target) => {
      const items: Item[] = [];
      for (const adapter of adapters) {
        const state = await adapter.read(reader, target);
        const plan = adapter.plan(target, state, instance);
        items.push(
          ...plan.changes.map((change) => ({ change })),
          ...plan.blocked.map((blocked) => ({ blocked })),
        );
      }
      const exitCode = items.some((item) => 'blocked' in item) ? 4 : items.length > 0 ? 1 : 0;
      return { items, exitCode };
    },
    ({ items, errors, skipped, scanned, excluded }) => ({
      changes: items.flatMap((item) => ('change' in item ? [item.change] : [])),
      blocked: items.flatMap((item) => ('blocked' in item ? [item.blocked] : [])),
      errors,
      skipped,
      scanned,
      excluded,
    }),
  );
  return { host, groups, notes };
}
