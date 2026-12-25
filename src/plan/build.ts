/** Building the plan of every selected group, with what applying it needs. */

import { createAdapters } from '../resources/registry.js';
import type {
  BuiltPlan,
  Config,
  GroupOutcome,
  PlanResult,
  ProjectPlan,
  Selectors,
  Session,
} from '../types/index.js';
import { walkGroups } from './walk.js';

/** Compare every selected project with the policy. Only reads. */
export async function buildPlan(
  session: Session,
  config: Config,
  selectors: Selectors,
): Promise<BuiltPlan> {
  const { reader, instance } = session;
  const adapters = createAdapters();
  const built = new Map<string, { id: number; projects: readonly ProjectPlan[] }>();

  const outcomes: GroupOutcome<PlanResult>[] = await walkGroups<ProjectPlan, PlanResult>(
    reader,
    config,
    selectors,
    async (_group, target) => {
      const plans = [];
      for (const adapter of adapters) {
        const state = await adapter.read(reader, target);
        plans.push({ adapter, ...adapter.plan(target, state, instance) });
      }
      const blocked = plans.flatMap((plan) => plan.blocked);
      const pending = plans.some((plan) => plan.planned.length > 0);
      const parts = plans.map(({ adapter, planned }) => ({ adapter, planned }));
      return {
        items: [{ target, parts, blocked }],
        exitCode: blocked.length > 0 ? 4 : pending ? 1 : 0,
      };
    },
    ({ id, items, errors, skipped, scanned, excluded }, group) => {
      built.set(group.path, { id, projects: items });
      return {
        changes: items.flatMap((project) =>
          project.parts.flatMap((part) => part.planned.map((item) => item.change)),
        ),
        blocked: items.flatMap((project) => project.blocked),
        errors,
        skipped,
        scanned,
        excluded,
      };
    },
  );

  const groups = outcomes.map((outcome) => ({
    outcome,
    projects: [],
    ...built.get(outcome.group),
  }));
  return { session, config, selectors, groups };
}
