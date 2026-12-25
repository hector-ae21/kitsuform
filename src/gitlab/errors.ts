import type { GitLabErrorKind } from '../types/index.js';

/** What a refusal says when GitLab already holds what was to be added. */
export const ALREADY_TAKEN = 'it says that it has already been taken';

/** A request that GitLab did not answer with what was asked. */
export class GitLabError extends Error {
  /**
   * @param kind - Why the request failed.
   * @param path - Path below the API, without its query.
   * @param message - What is wrong and what to do, free of secrets and control characters.
   * @param status - HTTP status, when there was an answer.
   */
  constructor(
    readonly kind: GitLabErrorKind,
    readonly path: string,
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'GitLabError';
  }
}
