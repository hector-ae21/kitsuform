/** Exit codes, and which one wins when several apply. */

import { KitsuformError } from './errors.js';
import { GitLabError } from './gitlab/errors.js';
import type { ExitCode, Failure, GitLabErrorKind, Outcome } from './types/index.js';

/** From the worst to the mildest. */
const PRECEDENCE: readonly ExitCode[] = [5, 3, 2, 4, 1, 0];

/** What a failed request means for the run. */
const OF_KIND: Readonly<Record<GitLabErrorKind, ExitCode>> = {
  auth: 3,
  forbidden: 3,
  'not-found': 3,
  'rate-limit': 5,
  unavailable: 5,
  invalid: 5,
  protocol: 5,
  moved: 2,
};

/** The code that describes all of the given ones. */
export function worstExit(codes: readonly ExitCode[]): ExitCode {
  return PRECEDENCE.find((code) => codes.includes(code)) ?? 0;
}

/** What one outcome of `apply` means for the run. */
export function outcomeExit({ status, code }: Outcome): ExitCode {
  if (status === 'applied') return 0;
  if (status === 'blocked') return code === 'blocked.declined' ? 1 : 4;
  return code === 'gitlab.auth' || code === 'gitlab.forbidden' ? 3 : 5;
}

/** Describe any thrown value as a failure with its exit code. */
export function failureOf(error: unknown): { failure: Failure; exitCode: ExitCode } {
  if (error instanceof KitsuformError) {
    return { failure: { code: error.code, message: error.message }, exitCode: error.exitCode };
  }
  if (error instanceof GitLabError) {
    return {
      failure: { code: `gitlab.${error.kind}`, message: error.message },
      exitCode: OF_KIND[error.kind],
    };
  }
  const message = error instanceof Error ? error.message : String(error);
  return {
    failure: { code: 'run.unexpected', message: `Unexpected error: ${message}` },
    exitCode: 5,
  };
}

/**
 * The same for one project that could not be read: a refusal leaves the rest of
 * the group valid, so it counts as unread. A rejected token and a failing
 * GitLab keep their own codes.
 */
export function projectFailureOf(error: unknown): { failure: Failure; exitCode: ExitCode } {
  const found = failureOf(error);
  const failedRun = found.exitCode === 5 || (error instanceof GitLabError && error.kind === 'auth');
  return failedRun ? found : { failure: found.failure, exitCode: 4 };
}
