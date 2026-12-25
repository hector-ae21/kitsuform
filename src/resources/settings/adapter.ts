/** The settings of a project. */

import { ALL_SETTINGS } from '../../config/shape.js';
import { KitsuformError } from '../../errors.js';
import { record } from '../../gitlab/body.js';
import { readGroup } from '../../gitlab/discover.js';
import { printable, quote } from '../../report/format.js';
import type {
  Blocked,
  Group,
  Instance,
  Planned,
  Reader,
  ResourceAdapter,
  SettingShape,
  SettingValue,
  Target,
  WriteFailure,
} from '../../types/index.js';
import { blockedOf, changeOf } from '../change.js';
import { attempt } from '../write.js';
import { VISIBILITY, observe, riskOf, sameValue, wantedValue } from './compare.js';

/** The project, and its namespace when a change of visibility has to be checked. */
export interface SettingsState {
  readonly attributes: Readonly<Record<string, unknown>>;
  readonly namespace?: Group;
}

/** What one setting is written as. */
export interface SettingWrite {
  readonly shape: SettingShape;
  readonly desired: SettingValue;
  readonly send: unknown;
}

function editionOf({ version, edition, tier }: Instance): string {
  return `GitLab ${printable(version)} (${edition}${tier ? `, ${printable(tier)}` : ''})`;
}

function encoded(shape: SettingShape, value: SettingValue): unknown {
  if (!shape.encoding) return value;
  return value === true ? shape.encoding.on : shape.encoding.off;
}

async function attributesOf(reader: Reader, id: number): Promise<Record<string, unknown>> {
  const path = `/projects/${id}`;
  return record(await reader.get(path), path);
}

const rank = (visibility: unknown): number => VISIBILITY.indexOf(String(visibility));

/** Create the adapter. It remembers each namespace it reads, so one belongs to one run. */
export function settingsAdapter(): ResourceAdapter<SettingsState, SettingWrite> {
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

    async read(reader, { resource: project, policy }) {
      if (policy.settings.size === 0) return { attributes: {} };
      const attributes = await attributesOf(reader, project.id);
      const desired = policy.settings.get('general.visibility');
      if (desired === undefined || desired === attributes['visibility']) return { attributes };
      return { attributes, namespace: await namespaceOf(reader, project.namespaceId) };
    },

    plan(target: Target, { attributes, namespace }, instance) {
      const planned: Planned<SettingWrite>[] = [];
      const blocked: Blocked[] = [];
      for (const { key, shape } of ALL_SETTINGS) {
        const desired = target.policy.settings.get(key);
        if (desired === undefined) continue;
        const observed = observe(attributes, shape);
        if (observed.state === 'unreadable') {
          throw new KitsuformError(`${observed.reason}.`, 'gitlab.unreadable', 4);
        }
        const to = wantedValue(shape, desired);
        if (observed.state === 'unavailable') {
          const reason = `${editionOf(instance)} did not return "${shape.attribute}". The role of the token may be too low (use Maintainer), or it may need another edition or tier or a newer version.`;
          blocked.push(blockedOf(target, key, to, 'unavailable.setting', reason));
          continue;
        }
        if (sameValue(shape, observed.value, desired)) continue;
        const widens = key === 'general.visibility' && rank(to) > rank(observed.value);
        const ceiling = target.bounds?.ceiling ?? namespace?.visibility;
        if (widens && namespace && rank(to) > rank(ceiling)) {
          const reason = `The group ${quote(namespace.fullPath)} is ${printable(String(ceiling))}, and a project cannot be wider than its group.`;
          blocked.push(blockedOf(target, key, to, 'conflict.visibility', reason));
          continue;
        }
        const risk = riskOf(key, observed.value, to);
        planned.push({
          change: changeOf(target, key, 'update', observed.value, to, risk),
          data: { shape, desired, send: encoded(shape, to) },
          ...(widens ? { last: true } : {}),
          /** A group that turns instance runners off does so for its projects too. */
          ...(key === 'ci.shared_runners' && to === false ? { settles: true } : {}),
        });
      }
      return { planned, blocked };
    },

    /** One request for the settings, and one for the default branch. */
    async apply({ writer, target }, planned) {
      const failures = new Map<string, WriteFailure>();
      const isBranch = (item: Planned<SettingWrite>) =>
        item.data.shape.attribute === 'default_branch';
      for (const batch of [planned.filter((item) => !isBranch(item)), planned.filter(isBranch)]) {
        if (batch.length === 0) continue;
        const body = Object.fromEntries(batch.map(({ data }) => [data.shape.attribute, data.send]));
        const failure = await attempt(() => writer.put(`/projects/${target.resource.id}`, body));
        if (failure) for (const { change } of batch) failures.set(change.id, failure);
      }
      return failures;
    },

    async verify(reader, { resource: project }, planned) {
      const attributes = await attributesOf(reader, project.id);
      const mismatches = new Map<string, string>();
      for (const { change, data } of planned) {
        const observed = observe(attributes, data.shape);
        if (observed.state === 'value' && sameValue(data.shape, observed.value, data.desired)) {
          continue;
        }
        const held =
          observed.state === 'value' ? printable(JSON.stringify(observed.value)) : observed.state;
        mismatches.set(change.id, `GitLab holds ${held}.`);
      }
      return mismatches;
    },
  };
}
