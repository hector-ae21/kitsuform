/** Refusing GitLab tokens written in a policy file. */

/** The prefixes GitLab gives its tokens. */
const TOKEN = /(?:glpat|gldt|glrt|glcbt|glptt|glsoat|glft)-[0-9A-Za-z_.-]{8,}/;

/**
 * The line of the first thing that looks like a token, comments and keys
 * included. Only the position is returned, never the value.
 */
export function tokenLine(raw: string): number | undefined {
  const at = raw.split('\n').findIndex((line) => TOKEN.test(line));
  return at < 0 ? undefined : at + 1;
}
