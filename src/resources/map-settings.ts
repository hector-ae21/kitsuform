/**
 * The settings of a project that GitLab keeps apart from its attributes, as one
 * document: push rules and merge request approvals.
 */

import { PROJECT_MAPS } from '../config/shape.js';
import { KitsuformError } from '../errors.js';
import { record } from '../gitlab/body.js';
import { printable } from '../report/format.js';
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
  Writer,
} from '../types/index.js';
import { blockedOf, changeOf } from './change.js';
import { isUnlicensed, unlessUnoffered, unofferedReason } from './premium.js';
import { observe, sameValue } from './settings/compare.js';
import { attempt } from './write.js';

/** One family of settings kept in a document of its own. */
export interface MapFamily {
  readonly family: 'push_rules' | 'approvals';
  /** The endpoint below the project. */
  readonly endpoint: string;
  /** What it is called in messages. */
  readonly noun: string;
  /** Whether GitLab may hold no document yet, which leaves every key unset. */
  readonly mayBeUnset: boolean;
  riskOf(name: string, from: unknown, to: SettingValue): Risk;
  /** Why what would be left cannot be had, with the keys it concerns. */
  conflict?(after: ReadonlyMap<string, unknown>): { names: string[]; reason: string } | undefined;
  /** Send the document; `exists` is `false` when it was never configured. */
  send(writer: Writer, path: string, body: object, exists: boolean): Promise<unknown>;
}

/** What GitLab holds: the document, or `null` when it was never configured. */
export interface MapState {
  readonly attributes?: Readonly<Record<string, unknown>> | null;
}

/** What one key is written as. */
export interface MapWrite {
  readonly shape: SettingShape;
  readonly desired: SettingValue;
  /** Everything the policy declares, which a new document takes. */
  readonly declared: Readonly<Record<string, unknown>>;
}

const encoded = (shape: SettingShape, value: SettingValue): unknown => {
  if (!shape.encoding) return value;
  return value === true ? shape.encoding.on : shape.encoding.off;
};

/** What a key means before a document exists, and what `null` means in it. */
const unset = (shape: SettingShape): SettingValue =>
  shape.kind === 'boolean' ? false : shape.kind === 'integer' ? 0 : '';

/** The declared keys of one family, in the order of the reference. */
export function declaredOf(family: string, settings: ReadonlyMap<string, SettingValue>) {
  return Object.entries(PROJECT_MAPS[family] ?? {}).flatMap(([name, shape]) => {
    const desired = settings.get(`${family}.${name}`);
    return desired === undefined ? [] : [{ name, shape, desired }];
  });
}

/**
 * The document of a project: `null` when it was never configured, and
 * `undefined` when GitLab does not offer it.
 */
export async function readDocument(
  reader: Reader,
  id: number,
  endpoint: string,
): Promise<Readonly<Record<string, unknown>> | null | undefined> {
  const path = `/projects/${id}/${endpoint}`;
  return unlessUnoffered(async () => {
    const body = await reader.get(path);
    return body === null || body === 'null' ? null : record(body, path);
  });
}

/** The value of one key in a document, in the words of the policy file. */
export function valueIn(
  attributes: Readonly<Record<string, unknown>> | null,
  shape: SettingShape,
): SettingValue | undefined {
  if (attributes === null) return unset(shape);
  const observed = observe(attributes, shape);
  if (observed.state === 'unavailable') return undefined;
  if (observed.state === 'unreadable') {
    throw new KitsuformError(`${observed.reason}.`, 'gitlab.unreadable', 4);
  }
  return (observed.value ?? unset(shape)) as SettingValue;
}

/** Create the adapter of one family. */
export function mapAdapter(definition: MapFamily): ResourceAdapter<MapState, MapWrite> {
  const { family, endpoint, noun } = definition;
  return {
    family,

    async read(reader, { resource: project, policy }) {
      if (declaredOf(family, policy.settings).length === 0) return {};
      const attributes = await readDocument(reader, project.id, endpoint);
      if (attributes === null && !definition.mayBeUnset) {
        const message = `GitLab returned no ${noun} for the project, so they cannot be compared.`;
        throw new KitsuformError(message, 'gitlab.unreadable', 4);
      }
      return attributes === undefined ? {} : { attributes };
    },

    plan(target: Target, { attributes }, instance) {
      const planned: Planned<MapWrite>[] = [];
      const blocked: Blocked[] = [];
      const declared = declaredOf(family, target.policy.settings);
      if (declared.length === 0) return { planned, blocked };
      const asked = Object.fromEntries(declared.map(({ name, desired }) => [name, desired]));
      if (attributes === undefined || isUnlicensed(instance)) {
        const reason = unofferedReason(noun, instance);
        blocked.push(blockedOf(target, family, asked, 'unavailable.setting', reason));
        return { planned, blocked };
      }
      const body = Object.fromEntries(
        declared.map(({ shape, desired }) => [shape.attribute, encoded(shape, desired)]),
      );
      const after = new Map<string, unknown>(
        Object.entries(PROJECT_MAPS[family] ?? {}).map(([name, shape]) => [
          name,
          target.policy.settings.get(`${family}.${name}`) ?? valueIn(attributes, shape),
        ]),
      );
      const conflict = definition.conflict?.(after);
      for (const { name, shape, desired } of declared) {
        const key = `${family}.${name}`;
        const observed = valueIn(attributes, shape);
        if (observed === undefined) {
          const reason = `GitLab did not return "${shape.attribute}". It may need another tier or a newer version.`;
          blocked.push(blockedOf(target, key, desired, 'unavailable.setting', reason));
          continue;
        }
        if (sameValue(shape, observed, desired)) continue;
        if (conflict?.names.includes(name)) {
          blocked.push(blockedOf(target, key, desired, 'incomplete.rule', conflict.reason));
          continue;
        }
        const exists = attributes !== null;
        const change = changeOf(
          target,
          key,
          exists ? 'update' : 'create',
          exists ? observed : null,
          desired,
          definition.riskOf(name, observed, desired),
        );
        planned.push({ change, data: { shape, desired, declared: body } });
      }
      return { planned, blocked };
    },

    async apply({ writer, target }, planned) {
      const [first] = planned;
      if (!first) return new Map();
      const exists = first.change.action === 'update';
      const body = exists
        ? Object.fromEntries(
            planned.map(({ data }) => [data.shape.attribute, encoded(data.shape, data.desired)]),
          )
        : first.data.declared;
      const path = `/projects/${target.resource.id}/${endpoint}`;
      const failure = await attempt(() => definition.send(writer, path, body, exists));
      return new Map<string, WriteFailure>(
        failure ? planned.map(({ change }) => [change.id, failure]) : [],
      );
    },

    async verify(reader, { resource: project }, planned) {
      const attributes = await readDocument(reader, project.id, endpoint);
      const mismatches = new Map<string, string>();
      for (const { change, data } of planned) {
        const held = attributes == null ? undefined : valueIn(attributes, data.shape);
        if (held !== undefined && sameValue(data.shape, held, data.desired)) continue;
        const said = held === undefined ? 'nothing' : printable(JSON.stringify(held));
        mismatches.set(change.id, `GitLab holds ${said}.`);
      }
      return mismatches;
    },
  };
}
