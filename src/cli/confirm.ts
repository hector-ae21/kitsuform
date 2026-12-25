/** Showing what will be applied and asking. The default is no. */

import { printable } from '../report/format.js';
import { groupLines } from '../report/text.js';
import type { CliArguments, Gate, Runtime } from '../types/index.js';

/** Where the gate writes. */
export interface GateOutput {
  /** Where the plan goes when no question follows it. */
  readonly show: (text: string) => void;
  /** Where the questions are asked, and what is said about them. */
  readonly note: (text: string) => void;
  /** Remove the secrets from what comes from GitLab or the policy. */
  readonly clean: <T>(value: T) => T;
}

/** A question without a terminal, or an answer that cannot be read, is a no. */
async function answer(runtime: Runtime, question: string): Promise<string> {
  try {
    return ((await runtime.ask?.(question)) ?? '').trim();
  } catch {
    return '';
  }
}

/**
 * Create the gate of a run. `--yes` answers the question, but destructive
 * changes also need `--allow-destructive` or the path of their group typed.
 */
export function createGate(
  args: CliArguments,
  runtime: Runtime,
  { show, note, clean }: GateOutput,
): Gate {
  const named = (text: string): string => printable(clean(text));
  return async (groups, host) => {
    const changes = groups.flatMap((group) =>
      group.result ? group.result.changes.map((change) => ({ group: group.group, change })) : [],
    );
    const refused = new Set<string>();
    if (changes.length === 0) return { proceed: true, refused };
    const asks = !args.yes && runtime.ask !== undefined;
    (asks ? note : show)(groupLines(clean(groups)).join('\n'));

    if (!args.yes) {
      if (!runtime.ask) {
        note('There is no terminal to confirm at, so nothing was applied. Pass --yes to apply.');
        return { proceed: false, refused };
      }
      const reply = await answer(
        runtime,
        `Apply ${changes.length} change(s) to ${named(host)}? [y/N] `,
      );
      if (!/^y(es)?$/i.test(reply)) {
        note('Declined. Nothing was applied.');
        return { proceed: false, refused };
      }
    }

    const destructive = changes.filter(({ change }) => change.risk === 'destructive');
    for (const group of new Set(destructive.map((entry) => entry.group))) {
      if (args.allowDestructive) break;
      const question = `The group "${named(group)}" has destructive changes. Type its path to confirm: `;
      if (!args.yes && (await answer(runtime, question)) === group) continue;
      note(`Nothing of "${named(group)}" will be applied: it has destructive changes.`);
      refused.add(group);
    }
    return { proceed: true, refused };
  };
}
