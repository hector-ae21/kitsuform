/** Recognising secrets, so that none is read from a policy file or written to one. */

/** The prefixes GitLab gives its tokens and its session cookie. */
const TOKEN =
  /(?:(?:glpat|gloas|gldt|glrtr|glrt|glcbt|gljsrt|glptt|glft|glimt|glagent|glwt|glsoat|glffct|glhcat)-|_gitlab_session=)[0-9A-Za-z_.%-]{8,}/;

/** A URL with a user part, empty or not, with or without a password. */
const URL_USER = /[a-z][a-z0-9+.-]*:\/\/[^\s/?#]*@/i;

/** A credential in the query of a URL. */
const URL_QUERY =
  /[?&](?:token|access_token|private_token|job_token|api_key|key|secret|password|sig|signature)=[^&#\s]/i;

/**
 * The line of the first thing that looks like a token, comments and keys
 * included. Only the position is returned, never the value.
 */
export function tokenLine(raw: string): number | undefined {
  const at = raw.split('\n').findIndex((line) => TOKEN.test(line));
  return at < 0 ? undefined : at + 1;
}

/**
 * Whether a text may hold a secret: a GitLab token, a URL that carries a user
 * or a credential, or the token in use.
 */
export function secretLike(text: string, token: string): boolean {
  return (
    tokenLine(text) !== undefined ||
    URL_USER.test(text) ||
    URL_QUERY.test(text) ||
    text.includes(token)
  );
}
