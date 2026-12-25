import { GitLabError } from './errors.js';

/**
 * Require an answer to be a mapping, and drop the secrets GitLab puts in it,
 * such as `runners_token`, so that they never travel further.
 *
 * @throws GitLabError when the answer is anything else.
 */
export function record(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new GitLabError('protocol', path, `GET ${path}: GitLab answered something unexpected.`);
  }
  return Object.fromEntries(Object.entries(value).filter(([key]) => !key.endsWith('_token')));
}
