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

/** The text a variable holds. A name is never looked up in what `env` inherits. */
export function readVariable(
  env: Readonly<Record<string, string | undefined>>,
  name: string,
): string | undefined {
  const value = Object.hasOwn(env, name) ? env[name] : undefined;
  return typeof value === 'string' ? value : undefined;
}

/** A text with the hexadecimal digits of its percent-escapes in lowercase. */
const lowerEscapes = (text: string): string =>
  text.replace(/%[0-9A-F]{2}/g, (escape) => escape.toLowerCase());

/** The other ways the address that a `url_from` holds may be written back. */
function addressForms(value: string): string[] {
  /** A lone surrogate cannot be encoded in a URL. */
  const held = value.trim().replace(/\p{Surrogate}/gu, '\ufffd');
  const url = URL.canParse(held) ? new URL(held) : undefined;
  const parts = url
    ? [url.href, `${url.pathname}${url.search}`].filter((part) => part.length >= SHORTEST_SAFE)
    : [];
  const lowered = [held, ...parts].flatMap((part) =>
    [part, encodeURIComponent(part), encodeURI(part)].map(lowerEscapes),
  );
  return [...new Set([...parts, ...lowered])];
}

/** What one policy takes from the environment. */
export interface Sources {
  /** The values to remove from everything written. */
  readonly values: readonly string[];
  /** The variables, as reports repeat them, whose value is too short to be hidden safely. */
  readonly short: readonly string[];
}

/**
 * The values the environment holds for every `value_from`, `url_from` and
 * `token_from` of a policy. An address from `url_from` also comes normalized, as
 * its path with the query, and with lowercase percent-escapes.
 */
export function secretsOf(
  policy: ResolvedPolicy,
  env: Readonly<Record<string, string | undefined>>,
): Sources {
  const addresses = (policy.webhooks ?? []).map((rule) => rule.url_from);
  const names = [
    ...(policy.variables ?? []).map((rule) => rule.value_from),
    ...(policy.webhooks ?? []).map((rule) => rule.token_from),
  ];
  const values: string[] = [];
  const short: string[] = [];
  const read = (name: string | undefined, forms: (value: string) => string[]): void => {
    const value = name === undefined ? undefined : readVariable(env, name);
    if (name === undefined || !value) return;
    const { length } = value.trim();
    if (length >= SHORTEST_CONCEALED) values.push(value, ...forms(value));
    if (length < SHORTEST_SAFE) short.push(shownSource(name));
  };
  for (const name of names) read(name, () => []);
  for (const name of addresses) read(name, addressForms);
  return { values, short };
}
