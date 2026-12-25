/**
 * The groups of a declared group that the policy manages, and how a change of
 * visibility in one of them depends on the others. Nothing can be wider than
 * the group it is in, so visibility widens from the top and narrows from the
 * bottom.
 */

import { isExcluded, resolveGroupPolicy, resolvePolicy } from '../config/resolve.js';
import { KitsuformError } from '../errors.js';
import { record } from '../gitlab/body.js';
import { readGroup } from '../gitlab/discover.js';
import { GitLabError } from '../gitlab/errors.js';
import { quote } from '../report/format.js';
import { VISIBILITY } from '../resources/settings/compare.js';
import type {
  Bounds,
  Group,
  GroupConfig,
  ProjectRef,
  Reader,
  ResolvedPolicy,
  Target,
} from '../types/index.js';
import type { Discovered } from './walk.js';

const rank = (visibility: unknown): number => VISIBILITY.indexOf(String(visibility));
const parentOf = (path: string): string => path.slice(0, path.lastIndexOf('/')).toLowerCase();

/** Something whose visibility takes part: what it has, and what is asked. */
interface Node {
  /** Full path, as GitLab spells it. */
  readonly path: string;
  readonly current: string;
  readonly desired: string | undefined;
  /** The id of the change that would make it `desired`. */
  readonly change: string;
}

/** What the plan of a group needs to know about the tree around it. */
export interface Tree {
  /** The managed group and subgroups, from the top down. */
  readonly targets: readonly Target[];
  /** What the group of a project will allow it to be. */
  readonly boundsOf: (project: ProjectRef) => Bounds | undefined;
  /** Ids of the changes a change of visibility waits for. */
  readonly needsOf: (path: string) => readonly string[];
}

const NOTHING: Tree = { targets: [], boundsOf: () => undefined, needsOf: () => [] };

const visibilityOf = (policy: ResolvedPolicy | undefined, key: string): string | undefined => {
  const value = policy?.settings.get(key);
  return typeof value === 'string' ? value : undefined;
};

/** Read the declared subgroups, which all must exist. */
async function subgroupsOf(reader: Reader, group: GroupConfig): Promise<[string, Group][]> {
  const found: [string, Group][] = [];
  for (const { path } of group.subgroups.values()) {
    const fullPath = `${group.path}/${path}`;
    try {
      found.push([path, await readGroup(reader, fullPath)]);
    } catch (error) {
      if (!(error instanceof GitLabError) || error.kind !== 'not-found') throw error;
      const elsewhere = error.status === undefined ? ` ${error.message}` : '';
      throw new KitsuformError(
        `The policy declares the subgroup ${quote(path)}, which the group ${quote(group.path)} does not have. Fix the path, or check that the token can see it.${elsewhere}`,
        'config.unknown-subgroup',
      );
    }
  }
  return found;
}

/** Every subgroup of a group, with what it is now. */
async function descendantsOf(reader: Reader, id: number) {
  const path = `/groups/${id}/descendant_groups`;
  return (await reader.getAll(path)).map((item) => {
    const body = record(item, path);
    return { path: String(body['full_path']), visibility: String(body['visibility']) };
  });
}

/** The widest of the things inside a group, once each is as narrow as asked. */
function floorOf(path: string, inside: ReadonlyMap<string, { path: string; lowest: string }>) {
  const below = `${path.toLowerCase()}/`;
  let floor: { path: string; visibility: string } | undefined;
  for (const [key, node] of inside) {
    if (!key.startsWith(below)) continue;
    if (floor && rank(node.lowest) <= rank(floor.visibility)) continue;
    floor = { path: node.path, visibility: node.lowest };
  }
  return floor;
}

/** The projects of a group as they take part, narrowed where the policy asks it. */
function projectNodes(group: GroupConfig, projects: readonly ProjectRef[]): Map<string, Node> {
  return new Map(
    projects.map((project): [string, Node] => {
      const policy = resolvePolicy(group, project.path);
      const managed =
        policy.manage &&
        !project.archived &&
        !project.pendingDeletion &&
        !isExcluded(group.exclude, project.path);
      const node = {
        path: project.fullPath,
        current: String(project.attributes['visibility']),
        desired: managed ? visibilityOf(policy, 'general.visibility') : undefined,
        change: `${project.fullPath}#general.visibility`,
      };
      return [project.fullPath.toLowerCase(), node];
    }),
  );
}

const narrowed = ({ current, desired }: Node): string =>
  desired !== undefined && rank(desired) < rank(current) ? desired : current;

/**
 * Read the managed groups of a declared group and work out, before anything is
 * planned, what each will be able to be.
 *
 * @throws KitsuformError when a declared subgroup does not exist.
 */
export async function readTree(
  reader: Reader,
  group: GroupConfig,
  { group: root, projects }: Discovered,
): Promise<Tree> {
  const found: [string, Group][] = [['', root], ...(await subgroupsOf(reader, group))];
  const targets: Target[] = [];
  for (const [path, held] of found) {
    const policy = resolveGroupPolicy(group, path);
    if (!policy) continue;
    const resource = { id: held.id, fullPath: held.fullPath, namespaceId: held.parentId };
    targets.push({ group: group.path, kind: 'group', resource, policy });
  }
  if (targets.length === 0) return NOTHING;
  targets.sort((left, right) =>
    left.resource.fullPath.localeCompare(right.resource.fullPath, 'en'),
  );

  const nodes = new Map<string, Node>(
    targets.map(({ resource, policy }) => {
      const current = found.find(([, held]) => held.id === resource.id)?.[1].visibility ?? '';
      const node = {
        path: resource.fullPath,
        current,
        desired: visibilityOf(policy, 'settings.visibility'),
        change: `${resource.fullPath}#settings.visibility`,
      };
      return [resource.fullPath.toLowerCase(), node];
    }),
  );
  const leaves = projectNodes(group, projects);

  /** What each thing inside the group is at its narrowest, from the bottom up. */
  const inside = new Map<string, { path: string; lowest: string }>();
  for (const [key, node] of leaves) inside.set(key, { path: node.path, lowest: narrowed(node) });
  const narrows = [...nodes.values()].some((node) => narrowed(node) !== node.current);
  if (narrows) {
    for (const { path, visibility } of await descendantsOf(reader, root.id)) {
      inside.set(path.toLowerCase(), { path, lowest: visibility });
    }
  }
  const floors = new Map<string, Bounds['floor']>();
  for (const [key, node] of [...nodes].reverse()) {
    if (narrowed(node) === node.current) continue;
    const floor = floorOf(node.path, inside);
    floors.set(key, floor);
    const lowest =
      floor && rank(floor.visibility) > rank(node.desired) ? node.current : narrowed(node);
    inside.set(key, { path: node.path, lowest });
  }

  /** What each managed group will be, from the top down. */
  const expected = new Map<string, string>();
  const widensRoot = rank(nodes.get(root.fullPath.toLowerCase())?.desired) > rank(root.visibility);
  const above =
    widensRoot && root.parentId !== 0
      ? (await readGroup(reader, root.parentId)).visibility
      : undefined;
  const ceilingOf = (path: string): string | undefined => {
    const parent = parentOf(path);
    if (path.toLowerCase() === root.fullPath.toLowerCase()) return above;
    return (
      expected.get(parent) ??
      found.find(([, held]) => held.fullPath.toLowerCase() === parent)?.[1].visibility
    );
  };
  for (const [key, node] of nodes) {
    const { current, desired } = node;
    const ceiling = ceilingOf(node.path);
    const widens =
      rank(desired) > rank(current) && (ceiling === undefined || rank(desired) <= rank(ceiling));
    expected.set(key, widens ? String(desired) : (inside.get(key)?.lowest ?? current));
  }

  const needs = new Map<string, readonly string[]>();
  for (const [key, node] of [...nodes, ...leaves]) {
    const parent = nodes.get(parentOf(node.path));
    if (
      parent &&
      rank(node.desired) > rank(node.current) &&
      rank(node.desired) > rank(parent.current)
    ) {
      needs.set(key, [parent.change]);
    }
    if (nodes.has(key) && narrowed(node) !== node.current) {
      const first = [...nodes, ...leaves]
        .filter(([, child]) => parentOf(child.path) === key)
        .filter(([, child]) => rank(child.current) > rank(node.desired))
        .map(([, child]) => child.change);
      if (first.length > 0) needs.set(key, first);
    }
  }

  return {
    targets: targets.map((target) => {
      const key = target.resource.fullPath.toLowerCase();
      const floor = floors.get(key);
      const ceiling = ceilingOf(target.resource.fullPath);
      const bounds = {
        ...(ceiling === undefined ? {} : { ceiling }),
        ...(floor ? { floor } : {}),
      };
      return { ...target, bounds };
    }),
    boundsOf: (project) => {
      const ceiling = expected.get(parentOf(project.fullPath));
      return ceiling === undefined ? undefined : { ceiling };
    },
    needsOf: (path) => needs.get(path.toLowerCase()) ?? [],
  };
}
