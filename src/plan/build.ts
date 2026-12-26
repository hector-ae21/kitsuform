/** Building the plan of every selected group, with what applying it needs. */

import { secretsOf } from '../config/secrets.js';
import { projectFailureOf, worstExit } from '../exit.js';
import { createAdapters } from '../resources/registry.js';
import type {
  BuiltPlan,
  ExitCode,
  GroupOutcome,
  Instance,
  LoadedConfig,
  PlanResult,
  Reader,
  ResourceAdapter,
  Selectors,
  Session,
  Target,
  TargetError,
  TargetPlan,
  Warning,
} from '../types/index.js';
import { readTree } from './tree.js';
import type { Tree } from './tree.js';
import { walkGroups } from './walk.js';

/** Compare one group or project, family by family. */
async function planTarget(
  reader: Reader,
  instance: Instance,
  adapters: readonly ResourceAdapter<unknown>[],
  target: Target,
  needs: readonly string[],
): Promise<TargetPlan> {
  const parts = [];
  const blocked = [];
  const ignoredBots = [];
  const warnings = [];
  let notCompared = 0;
  for (const adapter of adapters) {
    const state = await adapter.read(reader, target);
    const found = adapter.plan(target, state, instance);
    blocked.push(...found.blocked);
    ignoredBots.push(...(found.ignoredBots ?? []));
    notCompared += found.notCompared ?? 0;
    warnings.push(...(found.warnings ?? []));
    /** A change of visibility may have to wait for the one above or below it. */
    const planned = found.planned.map((item) =>
      needs.length > 0 && (item.phase !== undefined || item.last) ? { ...item, needs } : item,
    );
    parts.push({ adapter, planned });
  }
  return { target, parts, blocked, ignoredBots, notCompared, warnings };
}

const exitOf = ({ parts, blocked }: TargetPlan): ExitCode => {
  if (blocked.length > 0) return 4;
  return parts.some((part) => part.planned.length > 0) ? 1 : 0;
};

/** The groups of a tree, and what could not be read of them. */
interface Planned {
  readonly groups: readonly TargetPlan[];
  readonly errors: readonly TargetError[];
  readonly exitCode: ExitCode;
}

/** Compare every selected group and project with the policy. Only reads. */
export async function buildPlan(
  session: Session,
  config: LoadedConfig,
  selectors: Selectors,
): Promise<BuiltPlan> {
  const { reader, instance, token } = session;
  const secrets = {
    env: session.env,
    rotate: selectors.rotateSecrets === true,
    allowMissing: selectors.allowMissingValues === true,
    tier: instance.tier,
  };
  const short = new Set<string>();
  /** What a target reads is hidden before GitLab is asked anything about it. */
  const conceal = ({ policy }: Target): void => {
    const found = secretsOf(policy, session.env);
    session.secrets.push(...found.values.filter((value) => !session.secrets.includes(value)));
    for (const name of found.short) short.add(name);
  };
  const adapters = createAdapters(token.userId, secrets);
  const built = new Map<string, Omit<BuiltPlan['groups'][number], 'outcome'>>();
  const trees = new Map<string, Planned>();
  /** `--project` and `--type` are about projects only. */
  const groupsToo = selectors.project === undefined && selectors.type === undefined;

  const planTree = async (tree: Tree): Promise<Planned> => {
    const groups: TargetPlan[] = [];
    const errors: TargetError[] = [];
    const codes: ExitCode[] = [0];
    for (const target of tree.targets) {
      const path = target.resource.fullPath;
      try {
        conceal(target);
        const needs = tree.needsOf(path);
        const plan = await planTarget(reader, instance, adapters.group, target, needs);
        groups.push(plan);
        codes.push(exitOf(plan));
      } catch (error) {
        const { failure, exitCode } = projectFailureOf(error);
        errors.push({ kind: 'group', path, ...failure });
        codes.push(exitCode);
      }
    }
    return { groups, errors, exitCode: worstExit(codes) };
  };

  const outcomes: GroupOutcome<PlanResult>[] = await walkGroups<TargetPlan, PlanResult>(
    reader,
    config,
    selectors,
    async (group, discovered) => {
      const tree = groupsToo ? await readTree(reader, group, discovered) : undefined;
      if (tree) trees.set(group.path, await planTree(tree));
      return async (project) => {
        const bounds = tree?.boundsOf(project.resource);
        const target = bounds ? { ...project, bounds } : project;
        const needs = tree?.needsOf(project.resource.fullPath) ?? [];
        conceal(target);
        const plan = await planTarget(reader, instance, adapters.project, target, needs);
        return { items: [plan], exitCode: exitOf(plan) };
      };
    },
    ({ id, items, errors, skipped, scanned, excluded }, group) => {
      const above = trees.get(group.path) ?? { groups: [], errors: [] };
      built.set(group.path, { id, groups: above.groups, projects: items });
      const all = [...above.groups, ...items];
      return {
        changes: all.flatMap((plan) =>
          plan.parts.flatMap((part) => part.planned.map((item) => item.change)),
        ),
        blocked: all.flatMap((plan) => plan.blocked),
        errors: [...above.errors, ...errors],
        skipped,
        scanned,
        excluded,
        ignoredBots: new Set(all.flatMap((plan) => plan.ignoredBots)).size,
      };
    },
  );

  const groups = outcomes.map((outcome) => ({
    outcome: {
      ...outcome,
      exitCode: worstExit([outcome.exitCode, trees.get(outcome.group)?.exitCode ?? 0]),
    },
    groups: [],
    projects: [],
    ...built.get(outcome.group),
  }));
  const targets = [...built.values()].flatMap((group) => [...group.groups, ...group.projects]);
  const notCompared = targets.reduce((total, plan) => total + plan.notCompared, 0);
  const found = targets.flatMap((plan) => plan.warnings);
  const warnings: Warning[] = [
    ...new Map(found.map((warning) => [warning.message, warning])).values(),
    ...(notCompared > 0
      ? [
          {
            code: 'missing.not-compared',
            message: `${notCompared} value(s) were not compared: their environment variables are absent.`,
          },
        ]
      : []),
    ...[...short].map((name) => {
      const which = name === 'not shown' ? 'an environment variable' : `"${name}"`;
      return {
        code: 'secret.too-short',
        message: `The value of ${which} is shorter than 8 characters, too short to be hidden safely.`,
      };
    }),
  ];
  return { session, config, selectors, groups, warnings };
}
