/** The settings of a project. */

import { ALL_SETTINGS } from '../../config/shape.js';
import { KitsuformError } from '../../errors.js';
import { record } from '../../gitlab/body.js';
import { readGroup } from '../../gitlab/discover.js';
import { printable, quote } from '../../report/format.js';
import type {
  Blocked,
  Change,
  Group,
  Instance,
  Reader,
  ResourceAdapter,
  Target,
} from '../../types/index.js';
import { VISIBILITY, observe, riskOf, sameValue, wantedValue } from './compare.js';

/** The project, and its namespace when a change of visibility has to be checked. */
export interface SettingsState {
  readonly attributes: Readonly<Record<string, unknown>>;
  readonly namespace?: Group;
}

function editionOf({ version, edition, tier }: Instance): string {
  return `GitLab ${printable(version)} (${edition}${tier ? `, ${printable(tier)}` : ''})`;
}

/** Create the adapter. It remembers each namespace it reads, so one belongs to one run. */
export function settingsAdapter(): ResourceAdapter<SettingsState> {
  const namespaces = new Map<number, Promise<Group>>();
  const namespaceOf = (reader: Reader, id: number): Promise<Group> => {
    let found = namespaces.get(id);
    if (!found) {
      found = readGroup(reader, id);
      namespaces.set(id, found);
    }
    return found;
  };

  return {
    family: 'settings',

    async read(reader, { project, policy }) {
      const path = `/projects/${project.id}`;
      const attributes = record(await reader.get(path), path);
      const desired = policy.settings.get('general.visibility');
      if (desired === undefined || desired === attributes['visibility']) return { attributes };
      return { attributes, namespace: await namespaceOf(reader, project.namespaceId) };
    },

    plan({ group, project, policy }: Target, { attributes, namespace }, instance) {
      const changes: Change[] = [];
      const blocked: Blocked[] = [];
      for (const { key, shape } of ALL_SETTINGS) {
        const desired = policy.settings.get(key);
        if (desired === undefined) continue;
        const observed = observe(attributes, shape);
        if (observed.state === 'unreadable') {
          throw new KitsuformError(`${observed.reason}.`, 'gitlab.unreadable', 4);
        }
        const entry = {
          id: `${project.fullPath}#${key}`,
          group,
          project: project.fullPath,
          key,
          to: wantedValue(shape, desired),
        };
        if (observed.state === 'unavailable') {
          blocked.push({
            ...entry,
            code: 'unavailable.setting',
            reason: `${editionOf(instance)} did not return "${shape.attribute}". The role of the token may be too low (use Maintainer), or it may need another edition or tier or a newer version.`,
          });
          continue;
        }
        if (sameValue(shape, observed.value, desired)) continue;
        if (
          key === 'general.visibility' &&
          namespace &&
          VISIBILITY.indexOf(String(desired)) > VISIBILITY.indexOf(namespace.visibility)
        ) {
          blocked.push({
            ...entry,
            code: 'conflict.visibility',
            reason: `The group ${quote(namespace.fullPath)} is ${printable(namespace.visibility)}, and a project cannot be wider than its group.`,
          });
          continue;
        }
        changes.push({
          ...entry,
          from: observed.value,
          risk: riskOf(key, observed.value, entry.to),
        });
      }
      return { changes, blocked };
    },
  };
}
