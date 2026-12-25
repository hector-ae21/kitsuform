/** Which environment variables a policy reads its secrets from. */

import type { ResolvedPolicy } from '../types/index.js';

/** The variables that may hold the token of Kitsuform, in order. */
export const TOKEN_VARIABLES = ['KITSUFORM_TOKEN', 'GITLAB_TOKEN'];

/** A value shorter than this is too common in ordinary text to be removed from it. */
const SHORTEST_CONCEALED = 4;

/** A value shorter than this is too easily guessed to be hidden safely. */
const SHORTEST_SAFE = 8;

/**
 * The name of an environment variable as reports repeat it. A name that is not
 * written in capitals may be a secret put there by mistake.
 */
export function shownSource(name: string): string {
  return /^[A-Z_][A-Z0-9_]*$/.test(name) ? name : 'not shown';
}

/** What one policy takes from the environment. */
export interface Sources {
  /** The values to remove from everything written. */
  readonly values: readonly string[];
  /** The variables, as reports repeat them, whose value is too short to be hidden safely. */
  readonly short: readonly string[];
}

/** The values the environment holds for every `value_from` and `token_from` of a policy. */
export function secretsOf(
  policy: ResolvedPolicy,
  env: Readonly<Record<string, string | undefined>>,
): Sources {
  const names = [
    ...(policy.variables ?? []).map((rule) => rule.value_from),
    ...(policy.webhooks ?? []).map((rule) => rule.token_from),
  ];
  const values: string[] = [];
  const short: string[] = [];
  for (const name of names) {
    const value = name === undefined ? undefined : env[name];
    if (name === undefined || !value) continue;
    const { length } = value.trim();
    if (length >= SHORTEST_CONCEALED) values.push(value);
    if (length < SHORTEST_SAFE) short.push(shownSource(name));
  }
  return { values, short };
}
