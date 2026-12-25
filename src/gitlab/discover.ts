/** The projects of a group and of its subgroups. */

import type { Group, ProjectRef, Reader } from '../types/index.js';
import { record } from './body.js';
import { GitLabError } from './errors.js';

/** Read one group, by full path or id. */
export async function readGroup(reader: Reader, id: string | number): Promise<Group> {
  const path = `/groups/${encodeURIComponent(id)}`;
  const body = record(await reader.get(path, { with_projects: false }), path);
  return {
    id: Number(body['id']),
    fullPath: String(body['full_path']),
    visibility: String(body['visibility']),
    parentId: Number(body['parent_id'] ?? 0),
  };
}

/**
 * List every project of a group and of its subgroups, archived ones included.
 * Projects only shared with the group belong elsewhere and are not listed.
 *
 * @returns The group, and its projects ordered by path.
 */
export async function discoverProjects(
  reader: Reader,
  groupPath: string,
): Promise<{ group: Group; projects: ProjectRef[] }> {
  const group = await readGroup(reader, groupPath);
  const path = `/groups/${group.id}/projects`;
  const listed = await reader.getAll(path, {
    include_subgroups: true,
    with_shared: false,
    order_by: 'id',
    sort: 'asc',
  });
  const prefix = `${group.fullPath}/`.toLowerCase();
  const projects = listed
    .map((item) => projectOf(record(item, path), prefix, path))
    .sort((left, right) => left.fullPath.localeCompare(right.fullPath, 'en'));
  return { group, projects };
}

function projectOf(body: Record<string, unknown>, prefix: string, path: string): ProjectRef {
  const fullPath = String(body['path_with_namespace']);
  if (!fullPath.toLowerCase().startsWith(prefix)) {
    throw new GitLabError(
      'protocol',
      path,
      `GET ${path}: GitLab listed a project outside the group.`,
    );
  }
  return {
    id: Number(body['id']),
    fullPath,
    path: fullPath.slice(prefix.length),
    namespaceId: Number(record(body['namespace'], path)['id']),
    archived: body['archived'] === true,
    pendingDeletion: Boolean(body['marked_for_deletion_on'] ?? body['marked_for_deletion_at']),
    attributes: body,
  };
}
