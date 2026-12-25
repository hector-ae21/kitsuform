/** Which settings apply to one group or project. */

import type {
  Grant,
  GrantMode,
  GroupConfig,
  MemberLevel,
  PolicyLayer,
  ResolvedPolicy,
  ResourceLists,
  SettingValue,
} from '../types/index.js';
import { ALL_GROUP_SETTINGS, LISTS } from './shape.js';
import { isMapping } from './validate.js';

/** One layer, with the path of keys below the group that leads to it. */
interface Layer {
  readonly at: readonly string[];
  readonly policy: PolicyLayer;
}

/** A grant as written, under the name it was written with. */
type Written = MemberLevel | { readonly level: MemberLevel; readonly expires?: string };

const ACCESS = ['members', 'shared_with'] as const;

/** The members or shared groups of the layers, merged by name without case. */
class Access {
  private entries: Map<string, Grant> | undefined;
  private mode: GrantMode = 'additive';

  write(layer: Layer, family: string, held: unknown, origins: Map<string, readonly string[]>) {
    if (held === null) {
      this.entries = undefined;
      return;
    }
    const written = Object.entries(held as Record<string, Written | null>);
    this.entries ??= new Map();
    for (const [name, value] of written) {
      const key = name.toLowerCase();
      if (value === null) {
        this.entries.delete(key);
        continue;
      }
      const grant = typeof value === 'string' ? { level: value } : value;
      this.entries.set(key, { name, ...grant });
      origins.set(`${family}.${key}`, [...layer.at, family, name]);
    }
    if (written.length > 0 && this.entries.size === 0) this.entries = undefined;
  }

  writeMode(mode: GrantMode): void {
    this.mode = mode;
  }

  result() {
    return this.entries && { mode: this.mode, entries: [...this.entries.values()] };
  }
}

/** Combine layers key by key: a later one wins, lists are replaced, `null` removes. */
function combine(layers: readonly Layer[]): Omit<ResolvedPolicy, 'manage' | 'type'> {
  const settings = new Map<string, SettingValue>();
  const lists = new Map<string, unknown>();
  const origins = new Map<string, readonly string[]>();
  const access = { members: new Access(), shared_with: new Access() };

  const write = (key: string, value: unknown, at: readonly string[]) => {
    if (value === null) settings.delete(key);
    else {
      settings.set(key, value as SettingValue);
      origins.set(key, at);
    }
  };

  for (const layer of layers) {
    for (const family of ACCESS) {
      const held = layer.policy[family];
      if (held !== undefined) access[family].write(layer, family, held, origins);
      const mode = layer.policy[`${family}_mode`];
      if (mode !== undefined) {
        access[family].writeMode(mode as GrantMode);
        origins.set(`${family}_mode`, [...layer.at, `${family}_mode`]);
      }
    }
    for (const [key, held] of Object.entries(layer.policy)) {
      if (key.startsWith('members') || key.startsWith('shared_with')) continue;
      if (Object.hasOwn(LISTS, key)) {
        if (held === null) lists.delete(key);
        else lists.set(key, held);
        origins.set(key, [...layer.at, key]);
        continue;
      }
      for (const [name, value] of Object.entries(held as Record<string, unknown>)) {
        if (key === 'settings' && isMapping(value)) {
          for (const [part, inner] of Object.entries(value)) {
            write(`${key}.${name}.${part}`, inner, [...layer.at, key, name, part]);
          }
          continue;
        }
        write(`${key}.${name}`, value, [...layer.at, key, name]);
      }
    }
  }
  const members = access.members.result();
  const shared = access.shared_with.result();
  return {
    ...(Object.fromEntries(lists) as ResourceLists),
    ...(members ? { members } : {}),
    ...(shared ? { shared_with: shared } : {}),
    settings,
    origins,
  };
}

/**
 * Combine `defaults`, the type and the entry of a project, key by key.
 *
 * @param group - The declared group.
 * @param path - Path of the project below the group.
 */
export function resolvePolicy(group: GroupConfig, path: string): ResolvedPolicy {
  const declared = group.projects.get(path.toLowerCase());
  const type = declared?.type;
  const layers: Layer[] = [{ at: ['defaults'], policy: group.defaults }];
  const typed = type === undefined ? undefined : group.types.get(type);
  if (type !== undefined && typed) layers.push({ at: ['types', type], policy: typed });
  if (declared) layers.push({ at: ['projects', declared.path], policy: declared.policy });
  return {
    ...combine(layers),
    ...(type === undefined ? {} : { type }),
    manage: declared?.manage ?? true,
  };
}

/**
 * What the file asks of a group itself, or of one of its subgroups.
 *
 * @param path - Path below the group; empty for the group.
 * @returns `undefined` when the file declares nothing for it.
 */
export function resolveGroupPolicy(group: GroupConfig, path = ''): ResolvedPolicy | undefined {
  const subgroup = path === '' ? undefined : group.subgroups.get(path.toLowerCase());
  const layer: Layer | undefined =
    path === ''
      ? { at: [], policy: group.own }
      : subgroup && { at: ['subgroups', subgroup.path], policy: subgroup.policy };
  if (!layer) return undefined;
  const combined = combine([layer]);
  const known = ALL_GROUP_SETTINGS.some((setting) => combined.settings.has(setting.key));
  const listed = combined.variables?.length || combined.webhooks?.length;
  if (!known && !listed && !combined.members && !combined.shared_with) return undefined;
  return { ...combined, manage: true };
}

/**
 * Whether an `exclude` pattern matches a path below the group, without regard
 * to case. `*` stays within a segment and `**` crosses them.
 */
export function isExcluded(patterns: readonly string[], path: string): boolean {
  return patterns.some((pattern) => {
    const source = pattern
      .split(/(\*\*\/|\*\*|\*)/)
      .map((part) => {
        if (part === '**/') return '(?:.*/)?';
        if (part === '**') return '.*';
        if (part === '*') return '[^/]*';
        return part.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
      })
      .join('');
    return new RegExp(`^${source}$`, 'i').test(path);
  });
}
