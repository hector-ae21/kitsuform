/** Asking at the terminal of the process. */

import { createInterface } from 'node:readline/promises';
import type { Runtime } from '../types/index.js';

/**
 * The `ask` of a process whose input and error output are a terminal. Ctrl+C
 * and the end of input reject the question.
 */
export function terminalAsk(): Pick<Runtime, 'ask'> {
  if (!process.stdin.isTTY || !process.stderr.isTTY) return {};
  return {
    ask: async (question) => {
      const terminal = createInterface({ input: process.stdin, output: process.stderr });
      const stop = new AbortController();
      terminal.on('SIGINT', () => stop.abort());
      terminal.on('close', () => stop.abort());
      try {
        return await terminal.question(question, { signal: stop.signal });
      } finally {
        terminal.close();
      }
    },
  };
}
