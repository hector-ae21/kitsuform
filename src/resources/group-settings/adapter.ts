/** The settings of a group itself. */

import { ALL_GROUP_SETTINGS } from '../../config/shape.js';
import { KitsuformError } from '../../errors.js';
import { record } from '../../gitlab/body.js';
import { printable, quote } from '../../report/format.js';
import type {
  Blocked,
  Planned,
  Reader,
  ResourceAdapter,
  Risk,
  SettingShape,
  SettingValue,
  Target,
  WriteFailure,
} from '../../types/index.js';
import { blockedOf, changeOf } from '../change.js';
import { LEVELS, hasPeople, levelName, sideOf, width } from '../levels.js';
import { VISIBILITY, observe, sameValue } from '../settings/compare.js';
import { attempt } from '../write.js';

type Attributes = Readonly<Record<string, unknown>>;

/** A group as read, with the parts of its protection as settings of their own. */
export interface GroupState {
  readonly attributes: Attributes;
  /** The protection of new projects as GitLab holds it. */
  readonly protection: Attributes;
  readonly hasSubgroups: boolean;
}

/** What one setting of a group is written as. */
export interface GroupWrite {
  readonly shape: SettingShape;
  readonly desired: SettingValue;
  /** For a part of the protection: the whole of what GitLab holds. */
  readonly protection?: Attributes;
}

const PROTECTION = 'default_branch_protection_defaults';

/** The parts of the protection: their virtual attribute and the attribute GitLab holds. */
const PARTS: readonly (readonly [string, string])[] = [
  ['protection_push', 'allowed_to_push'],
  ['protection_merge', 'allowed_to_merge'],
  ['protection_force_push', 'allow_force_push'],
  ['protection_initial_push', 'developer_can_initial_push'],
];

const isLevels = (part: string): boolean => part.startsWith('allowed_to_');

/** Who may, in the words of the file, or `undefined` when it cannot express it. */
function levelWord(entries: unknown): string | undefined {
  const side = sideOf(entries);
  if (side.other || hasPeople(side) || side.keys.length > 0 || side.roles.length !== 1) {
    return undefined;
  }
  const name = levelName(side.roles);
  return Object.hasOwn(LEVELS, name) ? name : undefined;
}

/** Turn what GitLab returns into one attribute for each key of the file. */
function expand(body: Attributes): { attributes: Attributes; protection: Attributes } {
  const attributes: Record<string, unknown> = { ...body };
  if (Object.hasOwn(body, 'mentions_disabled')) {
    attributes['mentions_disabled'] = body['mentions_disabled'] === true;
  }
  if (Object.hasOwn(body, 'default_branch')) {
    attributes['default_branch'] = body['default_branch'] ?? '';
  }
  const protection = (body[PROTECTION] ?? {}) as Attributes;
  if (Object.hasOwn(body, PROTECTION)) {
    for (const [name, part] of PARTS) {
      const held = protection[part];
      if (isLevels(part)) attributes[name] = levelWord(held) ?? 'several';
      else attributes[name] = held === true;
    }
  }
  return { attributes, protection };
}

/** Read a group, with one attribute for each key of the file. */
export async function readGroupSettings(
  reader: Reader,
  id: number,
): Promise<Omit<GroupState, 'hasSubgroups'>> {
  const path = `/groups/${id}`;
  return expand(record(await reader.get(path, { with_projects: false }), path));
}

const rank = (visibility: unknown): number => VISIBILITY.indexOf(String(visibility));

/** From the fewest who may create to the most. */
const CREATORS = ['no one', 'administrator', 'owner', 'maintainer', 'developer'];

const looserWho = (from: unknown, to: unknown): boolean => {
  const before = width([LEVELS[from as keyof typeof LEVELS] ?? 0]);
  return width([LEVELS[to as keyof typeof LEVELS]]) > before;
};

/** Whether a change opens access or removes a safeguard. */
function riskOf(name: string, from: unknown, to: unknown): Risk {
  const opens: Readonly<Record<string, () => boolean>> = {
    visibility: () => rank(to) > rank(from),
    request_access: () => to === true,
    'two_factor.required': () => to === false,
    'two_factor.grace_period': () => Number(to) > Number(from),
    project_creation: () => CREATORS.indexOf(String(to)) > CREATORS.indexOf(String(from)),
    subgroup_creation: () => CREATORS.indexOf(String(to)) > CREATORS.indexOf(String(from)),
    lock_sharing: () => to === false,
    prevent_outside_sharing: () => to === false,
    'default_branch_protection.push': () => looserWho(from, to),
    'default_branch_protection.merge': () => looserWho(from, to),
    'default_branch_protection.allow_force_push': () => to === true,
    'default_branch_protection.developers_can_initial_push': () => to === true,
  };
  return opens[name]?.() ? 'sensitive' : 'normal';
}

/** Settings that GitLab also sets on every subgroup. */
const CASCADING = ['lock_sharing', 'shared_runners'];

/** What a part of the protection is sent as. */
function partValue(part: string, desired: SettingValue): unknown {
  if (!isLevels(part)) return desired;
  return [{ access_level: LEVELS[desired as keyof typeof LEVELS] }];
}

/** The protection to send, always with its four parts. */
function protectionOf(items: readonly Planned<GroupWrite>[]): Record<string, unknown> {
  const sent: Record<string, unknown> = { ...items[0]?.data.protection };
  for (const { data } of items) {
    const part = PARTS.find(([name]) => name === data.shape.attribute)?.[1] ?? '';
    sent[part] = partValue(part, data.desired);
  }
  return sent;
}

const isProtection = (item: Planned<GroupWrite>): boolean => item.data.protection !== undefined;

/** Why a part of the protection cannot be changed without losing something. */
function protectionProblem(
  declared: readonly string[],
  protection: Attributes,
): { code: 'conflict.access-levels' | 'incomplete.rule'; reason: string } | undefined {
  for (const [name, part] of PARTS) {
    const held = protection[part];
    const asked = declared.includes(name);
    if (held === undefined && !asked) {
      const reason = 'GitLab does not say what the other parts are. Declare all four.';
      return { code: 'incomplete.rule', reason };
    }
    if (!isLevels(part) || held === undefined) continue;
    const side = sideOf(held);
    if (side.other || hasPeople(side) || (asked && levelWord(held) === undefined)) {
      const reason =
        'The protection allows users, groups or several roles, which cannot be sent back. Change it by hand.';
      return { code: 'conflict.access-levels', reason };
    }
  }
  return undefined;
}

/** Create the adapter. */
export function groupSettingsAdapter(): ResourceAdapter<GroupState, GroupWrite> {
  return {
    family: 'settings',

    async read(reader, { resource, policy }) {
      if (policy.settings.size === 0) {
        return { attributes: {}, protection: {}, hasSubgroups: false };
      }
      const held = await readGroupSettings(reader, resource.id);
      const cascades = CASCADING.some((name) => policy.settings.has(`settings.${name}`));
      const subgroups = cascades ? await reader.getAll(`/groups/${resource.id}/subgroups`) : [];
      return { ...held, hasSubgroups: subgroups.length > 0 };
    },

    plan(target: Target, { attributes, protection, hasSubgroups }) {
      const planned: Planned<GroupWrite>[] = [];
      const blocked: Blocked[] = [];
      const declared = ALL_GROUP_SETTINGS.filter(({ key }) => target.policy.settings.has(key));
      const parts = declared
        .map(({ shape }) => shape.attribute)
        .filter((attribute) => attribute.startsWith('protection_'));
      for (const { key, name, shape } of declared) {
        const desired = target.policy.settings.get(key) as SettingValue;
        const stop = (code: Blocked['code'], reason: string) =>
          blocked.push(blockedOf(target, key, desired, code, reason));
        const observed = observe(attributes, shape);
        if (observed.state === 'unreadable') {
          throw new KitsuformError(`${observed.reason}.`, 'gitlab.unreadable', 4);
        }
        if (observed.state === 'unavailable') {
          const why =
            name === 'prevent_outside_sharing' && target.resource.namespaceId !== 0
              ? 'Only a top-level group has it.'
              : `GitLab did not return "${shape.attribute}". The role of the token may be too low (use Owner), or it may need another edition or tier or a newer version.`;
          stop('unavailable.setting', why);
          continue;
        }
        const from = observed.value;
        if (sameValue(shape, from, desired)) continue;
        const part = shape.attribute.startsWith('protection_');
        const problem = part ? protectionProblem(parts, protection) : undefined;
        if (problem) {
          stop(problem.code, problem.reason);
          continue;
        }
        let phase: 'widen' | 'narrow' | undefined;
        if (name === 'visibility') {
          const { ceiling, floor } = target.bounds ?? {};
          phase = rank(desired) > rank(from) ? 'widen' : 'narrow';
          if (phase === 'widen' && ceiling !== undefined && rank(desired) > rank(ceiling)) {
            stop('conflict.visibility', `The group above will be ${printable(ceiling)}.`);
            continue;
          }
          if (phase === 'narrow' && floor && rank(floor.visibility) > rank(desired)) {
            const reason = `${quote(floor.path)} inside it would stay ${printable(floor.visibility)}, and nothing can be wider than its group.`;
            stop('conflict.visibility', reason);
            continue;
          }
        }
        const note =
          hasSubgroups && CASCADING.includes(name)
            ? 'GitLab sets it on the subgroups too.'
            : undefined;
        planned.push({
          change: changeOf(target, key, 'update', from, desired, riskOf(name, from, desired), note),
          data: { shape, desired, ...(part ? { protection } : {}) },
          ...(phase ? { phase } : {}),
          ...(CASCADING.includes(name) ? { settles: true } : {}),
        });
      }
      return { planned, blocked };
    },

    /** One request for the settings, and one for the visibility. */
    async apply({ writer, target }, planned) {
      const failures = new Map<string, WriteFailure>();
      const isVisibility = (item: Planned<GroupWrite>) =>
        item.data.shape.attribute === 'visibility';
      for (const batch of [
        planned.filter((item) => !isVisibility(item)),
        planned.filter(isVisibility),
      ]) {
        if (batch.length === 0) continue;
        const body: Record<string, unknown> = {};
        for (const { data } of batch.filter((item) => !isProtection(item))) {
          const { shape, desired } = data;
          body[shape.attribute] = shape.encoding
            ? shape.encoding[desired === true ? 'on' : 'off']
            : (shape.stored?.[String(desired)] ?? desired);
        }
        const protection = batch.filter(isProtection);
        if (protection.length > 0) body[PROTECTION] = protectionOf(protection);
        const failure = await attempt(() => writer.put(`/groups/${target.resource.id}`, body));
        if (failure) for (const { change } of batch) failures.set(change.id, failure);
      }
      return failures;
    },

    async verify(reader, { resource }, planned) {
      const { attributes } = await readGroupSettings(reader, resource.id);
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
