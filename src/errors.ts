import type { ExitCode } from './types/index.js';

/** A failure with a stable code and the exit code it leads to. */
export class KitsuformError extends Error {
  /**
   * @param message - What is wrong, where, and what to do. External text in it is already escaped.
   * @param code - Stable identifier, such as `usage.unknown-option`.
   * @param exitCode - The documented exit code of this failure.
   */
  constructor(
    message: string,
    readonly code: string,
    readonly exitCode: ExitCode = 2,
  ) {
    super(message);
    this.name = 'KitsuformError';
  }
}
