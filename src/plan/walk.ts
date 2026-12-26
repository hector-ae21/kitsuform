/** Going through the projects of the selected groups. */

import { isExcluded, resolvePolicy } from '../config/resolve.js';
import { KitsuformError } from '../errors.js';
import { failureOf, projectFailureOf, worstExit } from '../exit.js';
import { discoverProjects } from '../gitlab/discover.js';
import { quote } from '../report/format.js';
import type {
  Coverage,
  ExitCode,
  Group,
  GroupConfig,
  GroupOutcome,
  LoadedConfig,
  ProjectRef,
  ProjectTarget,
  Reader,
  Selectors,
  Skipped,
  SkipReason,
  TargetError,
} from '../types/index.js';

/** The declared groups a run is about, with the selectors checked against the file. */
export function selectGroups(config: LoadedConfig, selectors: Selectors): readonly GroupConfig[] {
  const wanted = (selectors.groups ?? []).map((path) => ({ path, lower: path.toLowerCase() }));
  for (const { path, lower } of wanted) {
    if (config.groups.some((group) => group.path.toLowerCase() === lower)) continue;
    throw new KitsuformError(
      `--group ${quote(path)} is not a group of the policy.`,
      'usage.unknown-group',
    );
  }
  const groups = config.groups.filter(
    (group) =>
      wanted.length === 0 || wanted.some(({ lower }) => lower === group.path.toLowerCase()),
  );
  const { type } = selectors;
  if (type !== undefined && !groups.some((group) => group.types.has(type))) {
    throw new KitsuformError(
      `--type ${quote(type)} is not a type of the selected groups.`,
      'usage.unknown-type',
    );
  }
  return groups;
}

/** What a visit of one project adds to the result of its group. */
export interface Visit<Item> {
  readonly items: readonly Item[];
  /** The exit code these items alone would give. */
  readonly exitCode: ExitCode;
}

/** The coverage of a group, and what its visits found. */
export interface Walked<Item> extends Coverage {
  readonly items: readonly Item[];
  readonly exitCode: ExitCode;
  /** Id of the group. */
  readonly id: number;
}

/** A declared group as GitLab lists it. */
export interface Discovered {
  readonly group: Group;
  readonly projects: readonly ProjectRef[];
}

/** A project of a group that the file declares but GitLab does not list. */
function checkDeclared(group: GroupConfig, projects: readonly ProjectRef[]): void {
  const found = new Set(projects.map((project) => project.path.toLowerCase()));
  const unknown = [...group.projects.values()].filter(
    (declared) => !found.has(declared.path.toLowerCase()),
  );
  if (unknown.length === 0) return;
  const names = unknown.map((declared) => quote(declared.path)).join(', ');
  throw new KitsuformError(
    `The policy declares projects that are not in the group ${quote(group.path)}: ${names}. Fix the path, or check that the token can see them.`,
    'config.unknown-project',
  );
}

function skipReason(project: ProjectRef, manage: boolean): SkipReason | undefined {
  if (project.pendingDeletion) return 'pending-deletion';
  if (project.archived) return 'archived';
  return manage ? undefined : 'unmanaged';
}

/**
 * Discover the projects of one group and visit those that are managed. A
 * project that cannot be read becomes an error entry and the rest go on.
 *
 * @param matched - Called when `--project` names a project of this group.
 * @throws KitsuformError when the file declares a project the group does not have.
 */
async function walkGroup<Item>(
  reader: Reader,
  group: GroupConfig,
  selectors: Selectors,
  prepare: (discovered: Discovered) => Promise<(target: ProjectTarget) => Promise<Visit<Item>>>,
  matched: () => void,
): Promise<Walked<Item>> {
  const discovered = await discoverProjects(reader, group.path);
  const { projects } = discovered;
  checkDeclared(group, projects);
  const visit = await prepare(discovered);

  const wanted = selectors.project?.toLowerCase();
  const skipped: Skipped[] = [];
  const targets: ProjectTarget[] = [];
  let excluded = 0;
  for (const project of projects) {
    const names = [project.path.toLowerCase(), project.fullPath.toLowerCase()];
    if (wanted !== undefined && !names.includes(wanted)) continue;
    matched();
    const policy = resolvePolicy(group, project.path);
    if (selectors.type !== undefined && policy.type !== selectors.type) continue;
    if (isExcluded(group.exclude, project.path)) {
      excluded += 1;
      continue;
    }
    const reason = skipReason(project, policy.manage);
    if (reason) skipped.push({ path: project.fullPath, reason });
    else targets.push({ group: group.path, kind: 'project', resource: project, policy });
  }

  type Failed = { readonly error: TargetError; readonly exitCode: ExitCode };
  const visits = await Promise.all(
    targets.map(async (target): Promise<Visit<Item> | Failed> => {
      try {
        return await visit(target);
      } catch (error) {
        const { failure, exitCode } = projectFailureOf(error);
        const path = target.resource.fullPath;
        return { error: { kind: 'project', path, ...failure }, exitCode };
      }
    }),
  );
  const errors = visits.flatMap((entry) => ('error' in entry ? [entry.error] : []));
  return {
    id: discovered.group.id,
    items: visits.flatMap((entry) => ('items' in entry ? entry.items : [])),
    exitCode: worstExit(visits.map((entry) => entry.exitCode)),
    errors,
    skipped,
    scanned: targets.length - errors.length,
    excluded,
  };
}

/**
 * Walk the selected groups one after another. A group that fails does not stop
 * the others.
 *
 * @param prepare - Run for each group once its projects are listed; gives what
 * visits them.
 * @param finish - Turn what was walked into the result of the group.
 * @throws KitsuformError when a selector matches nothing.
 */
export async function walkGroups<Item, Result>(
  reader: Reader,
  config: LoadedConfig,
  selectors: Selectors,
  prepare: (
    group: GroupConfig,
    discovered: Discovered,
  ) => Promise<(target: ProjectTarget) => Promise<Visit<Item>>>,
  finish: (walked: Walked<Item>, group: GroupConfig) => Result,
): Promise<GroupOutcome<Result>[]> {
  const outcomes: GroupOutcome<Result>[] = [];
  let matched = false;
  const match = (): void => {
    matched = true;
  };
  for (const group of selectGroups(config, selectors)) {
    try {
      const walked = await walkGroup(
        reader,
        group,
        selectors,
        (discovered) => prepare(group, discovered),
        match,
      );
      outcomes.push({
        group: group.path,
        exitCode: walked.exitCode,
        result: finish(walked, group),
      });
    } catch (error) {
      const { failure, exitCode } = failureOf(error);
      outcomes.push({ group: group.path, exitCode, error: failure });
    }
  }
  if (selectors.project !== undefined && !matched && outcomes.every((entry) => !entry.error)) {
    throw new KitsuformError(
      `--project ${quote(selectors.project)} is not a project of the selected groups.`,
      'usage.unknown-project',
    );
  }
  return outcomes;
}
