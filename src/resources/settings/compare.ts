/** How the value of one setting is observed and compared. */

import type { Observed, Risk, SettingShape, SettingValue } from '../../types/index.js';

/** Visibility levels, from the narrowest. */
export const VISIBILITY = ['private', 'internal', 'public'];

/**
 * Read one setting from the attributes of a project, in the terms of the
 * policy file. An absent attribute is `unavailable`; a `null` boolean reads as
 * `false` sent by GitLab, so as `true` where the policy says the opposite;
 * content that cannot be compared is `unreadable`.
 */
export function observe(
  attributes: Readonly<Record<string, unknown>>,
  shape: SettingShape,
): Observed {
  if (!Object.hasOwn(attributes, shape.attribute)) return { state: 'unavailable' };
  const raw = attributes[shape.attribute];
  const unreadable: Observed = {
    state: 'unreadable',
    reason: `GitLab returned "${shape.attribute}" in an unexpected form`,
  };
  if (shape.kind === 'boolean') {
    if (raw === null) return { state: 'value', value: shape.encoding?.on === false };
    const { on, off } = shape.encoding ?? { on: true, off: false };
    return raw === on || raw === off ? { state: 'value', value: raw === on } : unreadable;
  }
  if (shape.kind === 'texts' && !Array.isArray(raw)) return unreadable;
  const word = Object.entries(shape.stored ?? {}).find(([, held]) => held === raw)?.[0];
  return { state: 'value', value: word ?? raw };
}

/** Whether what GitLab holds is what the policy asks for. */
export function sameValue(shape: SettingShape, observed: unknown, desired: SettingValue): boolean {
  if (shape.kind === 'text') return (observed ?? '') === desired;
  if (shape.kind === 'texts') {
    const held = topicSet(observed as readonly unknown[]);
    const wanted = topicSet(desired as readonly string[]);
    return held.size === wanted.size && [...wanted.keys()].every((key) => held.has(key));
  }
  return observed === desired;
}

/** The value to ask for: a list without repeats that differ only in case. */
export function wantedValue(shape: SettingShape, desired: SettingValue): SettingValue {
  return shape.kind === 'texts' ? [...topicSet(desired as readonly string[]).values()] : desired;
}

function topicSet(topics: readonly unknown[]): Map<string, string> {
  const set = new Map<string, string>();
  for (const topic of topics.map(String)) {
    if (!set.has(topic.toLowerCase())) set.set(topic.toLowerCase(), topic);
  }
  return set;
}

/**
 * Whether a change opens access, removes a safeguard or makes GitLab discard
 * data: without keeping the latest artifacts, older ones expire and are deleted.
 */
export function riskOf(key: string, from: unknown, to: SettingValue): Risk {
  if (key === 'ci.keep_latest_artifact' && to === false) return 'destructive';
  const widens =
    key === 'general.visibility' &&
    VISIBILITY.indexOf(String(to)) > VISIBILITY.indexOf(String(from));
  const opens = ['features.forks', 'general.request_access', 'ci.public_jobs'].includes(key);
  const unguards =
    to === false &&
    ['merge.pipelines_must_succeed', 'merge.threads_must_be_resolved'].includes(key);
  return widens || opens || unguards ? 'sensitive' : 'normal';
}
