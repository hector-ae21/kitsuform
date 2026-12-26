/** Showing the address of a webhook without what may be secret in it. */

/** A part of a path that is an ordinary word, which is shown. */
const ORDINARY = /^(?:v\d{1,2}|[a-z]+(?:[-_.][a-z]+)*)$/;
const LONGEST = 32;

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
