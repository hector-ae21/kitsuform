/** Which settings apply to one project. */

import type {
  GroupConfig,
  PolicyLayer,
  ResolvedPolicy,
  ResourceLists,
  SettingValue,
} from '../types/index.js';
import { LISTS } from './shape.js';

/**
 * Combine `defaults`, the type and the entry of a project, key by key. A later
 * layer wins, lists are replaced, and `null` leaves the key unmanaged.
 *
 * @param group - The declared group.
 * @param path - Path of the project below the group.
 */
export function resolvePolicy(group: GroupConfig, path: string): ResolvedPolicy {
  const declared = group.projects.get(path.toLowerCase());
  const type = declared?.type;
  const layers: (PolicyLayer | undefined)[] = [
    group.defaults,
    type === undefined ? undefined : group.types.get(type),
    declared?.policy,
  ];
  const settings = new Map<string, SettingValue>();
  const lists = new Map<string, unknown>();
  for (const layer of layers) {
    for (const [key, held] of Object.entries(layer ?? {})) {
      if (Object.hasOwn(LISTS, key)) {
        if (held === null) lists.delete(key);
        else lists.set(key, held);
        continue;
      }
      for (const [name, value] of Object.entries(held as Record<string, SettingValue | null>)) {
        if (value === null) settings.delete(`${key}.${name}`);
        else settings.set(`${key}.${name}`, value);
      }
    }
  }
  return {
    ...(Object.fromEntries(lists) as ResourceLists),
    ...(type === undefined ? {} : { type }),
    manage: declared?.manage ?? true,
    settings,
  };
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
