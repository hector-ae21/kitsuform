/** Writing once and finding out what happened. */

import { GitLabError } from '../gitlab/errors.js';
import type { WriteFailure } from '../types/index.js';

/**
 * Send one write.
 *
 * @returns What went wrong, or `undefined` when GitLab answered success.
 */
export async function attempt(write: () => Promise<unknown>): Promise<WriteFailure | undefined> {
  try {
    await write();
    return undefined;
  } catch (error) {
    if (!(error instanceof GitLabError)) throw error;
    return {
      code: `gitlab.${error.kind}`,
      message: error.message,
      uncertain: error.kind === 'unavailable' || error.kind === 'protocol',
    };
  }
}

/**
 * Send one write and read back, for a step that later steps depend on. After an
 * answer that leaves the outcome unknown, what GitLab holds decides.
 *
 * @param holds - Whether GitLab now holds what was written.
 */
export async function confirm(
  write: () => Promise<unknown>,
  holds: () => Promise<boolean>,
): Promise<WriteFailure | undefined> {
  const failure = await attempt(write);
  if (failure && !failure.uncertain) return failure;
  try {
    if (await holds()) return undefined;
  } catch {
    return failure ?? { code: 'verify.unreadable', message: 'The write could not be read back.' };
  }
  return (
    failure ?? {
      code: 'verify.mismatch',
      message: 'GitLab answered success but does not hold the change.',
    }
  );
}
