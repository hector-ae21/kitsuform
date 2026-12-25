/** Merging a file onto the files it imports. */

import type { Shape } from '../types/index.js';
import { isMapping } from './validate.js';

/**
 * Put `over` on top of `base`: mappings combine by key, everything else, lists
 * and `null` included, is replaced. Neither input is modified.
 */
export function mergeByShape(shape: Shape, base: unknown, over: unknown): unknown {
  if ((shape.kind !== 'object' && shape.kind !== 'map') || !isMapping(over) || !isMapping(base)) {
    return over;
  }
  const folds = shape.kind === 'map' && shape.foldsCase;
  const fold = (key: string): string => (folds ? key.toLowerCase() : key);
  const merged = new Map(Object.entries(base).map(([key, value]) => [fold(key), { key, value }]));
  for (const [key, value] of Object.entries(over)) {
    const child = shape.kind === 'map' ? shape.values : shape.fields[key];
    const held = merged.get(fold(key));
    merged.set(fold(key), {
      key,
      value: held && child ? mergeByShape(child, held.value, value) : value,
    });
  }
  return Object.fromEntries([...merged.values()].map(({ key, value }) => [key, value]));
}
