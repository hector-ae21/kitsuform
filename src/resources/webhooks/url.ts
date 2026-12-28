/** The address of a webhook: what it may be, where it comes from and what is shown of it. */

import { readVariable } from '../../config/secrets.js';
import type { WebhookRule } from '../../types/index.js';

/** A part of a path that is an ordinary word, which is shown. */
const ORDINARY = /^(?:v\d{1,2}|[a-z]+(?:[-_.][a-z]+)*)$/;
const LONGEST = 32;

/** Whether a text is an address a webhook can have, written as it is sent. */
export function isWebhookUrl(text: string): boolean {
  if (!/^https?:\/\/[^\s\\]+$/i.test(text) || /^[a-z]+:\/\/[^/?#]*@/i.test(text)) return false;
  try {
    const { username, password } = new URL(text);
    return username === '' && password === '';
  } catch {
    return false;
  }
}

/**
 * The address a rule asks for, or `undefined` when the variable that `url_from`
 * names does not hold one.
 */
export function addressOf(
  { url, url_from }: WebhookRule,
  env: Readonly<Record<string, string | undefined>>,
): string | undefined {
  if (url_from === undefined) return url;
  const held = readVariable(env, url_from) ?? '';
  return isWebhookUrl(held) ? held : undefined;
}

/**
 * The URL as reports show it: its origin and the parts of its path that are
 * ordinary words. Any other part is `...`, and so are the query and the fragment.
 */
export function shownUrl(url: string): string {
  const { origin, pathname, search, hash } = new URL(url);
  const path = pathname
    .split('/')
    .map((part) => (part === '' || (part.length <= LONGEST && ORDINARY.test(part)) ? part : '...'))
    .join('/');
  return `${origin}${path}${search ? '?...' : ''}${hash ? '#...' : ''}`;
}
