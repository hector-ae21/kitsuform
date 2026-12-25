/** A plan in a file: written by `plan --out`, checked against reality by `apply --plan`. */

import { createHash, randomBytes } from 'node:crypto';
import { lstatSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { KitsuformError } from '../errors.js';
import { readCapped } from '../files.js';
import { quote } from '../report/format.js';
import { planSchema } from '../report/schema.js';
import type { BuiltPlan, Config, SavedPlan, Session } from '../types/index.js';
import { version } from '../version.js';
import { firstProblem } from './json-schema.js';
import type { Schema } from './json-schema.js';

const MAX_BYTES = 5 * 1024 * 1024;
const MINUTE_MS = 60_000;

function digestOf(config: Config): string {
  return createHash('sha256').update(JSON.stringify(config.sources)).digest('hex');
}

/** The groups of a plan as they are saved. */
function groupsOf(plan: BuiltPlan): SavedPlan['groups'] {
  return plan.groups.map(({ outcome, id }) => ({
    path: outcome.group,
    id: id ?? 0,
    changes: outcome.result?.changes ?? [],
  }));
}

/** Whether every selected group and project could be read. */
export function isComplete(plan: BuiltPlan): boolean {
  return plan.groups.every(({ outcome }) => outcome.result?.errors.length === 0);
}

/**
 * Describe a complete plan for a file. It holds no secret.
 *
 * @param minutes - How long it stays valid.
 */
export function savedPlanOf(plan: BuiltPlan, minutes: number, now: number): SavedPlan {
  const { config, session, selectors } = plan;
  return {
    schemaVersion: 1,
    kitsuformVersion: version(),
    host: session.host,
    userId: session.token.userId,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + minutes * MINUTE_MS).toISOString(),
    configDigest: digestOf(config),
    sources: config.sources,
    selectors: {
      groups: [...(selectors.groups ?? [])],
      ...(selectors.project === undefined ? {} : { project: selectors.project }),
      ...(selectors.type === undefined ? {} : { type: selectors.type }),
    },
    groups: groupsOf(plan),
  };
}

/**
 * Write a plan readable only by its owner. An existing path is only replaced
 * when it is a regular file.
 *
 * @throws KitsuformError when it cannot be written.
 */
export function writeSavedPlan(path: string, plan: SavedPlan): void {
  const refuse = (why: string): never => {
    throw new KitsuformError(`Cannot save the plan to ${quote(path)}: ${why}.`, 'plan.unwritable');
  };
  const content = `${JSON.stringify(plan, null, 2)}\n`;
  if (Buffer.byteLength(content) > MAX_BYTES) refuse('it is larger than 5 MB. Select fewer groups');
  if (lstatSync(path, { throwIfNoEntry: false })?.isFile() === false) {
    refuse('it exists and is not a regular file');
  }
  const temporary = `${path}.${randomBytes(6).toString('hex')}.tmp`;
  try {
    writeFileSync(temporary, content, { flag: 'wx', mode: 0o600 });
    renameSync(temporary, path);
  } catch {
    rmSync(temporary, { force: true });
    refuse('check that the directory exists and can be written');
  }
}

/**
 * Read a saved plan. The file is not trusted: its size is bounded and it must
 * match the published schema exactly.
 *
 * @throws KitsuformError when it does not.
 */
export function readSavedPlan(path: string): SavedPlan {
  const refuse = (why: string): never => {
    throw new KitsuformError(`The saved plan ${quote(path)} ${why}.`, 'plan.invalid');
  };
  let content: { text: string } | { refusal: string };
  let data: unknown;
  try {
    content = readCapped(path, MAX_BYTES);
    data = 'text' in content ? JSON.parse(content.text) : undefined;
  } catch {
    return refuse('cannot be read as JSON. Make a new one with "plan --out"');
  }
  if ('refusal' in content) return refuse(content.refusal);
  const problem = firstProblem(planSchema() as Schema, data);
  if (problem) return refuse(`is not a plan: it is wrong at ${quote(problem)}`);
  return data as SavedPlan;
}

function stale(why: string, code = 'plan.mismatch'): KitsuformError {
  return new KitsuformError(`The saved plan ${why} Make a new one with "plan --out".`, code);
}

/** Check what can be checked before contacting GitLab. */
export function checkSavedConfig(saved: SavedPlan, config: Config, now: number): void {
  if (saved.kitsuformVersion !== version()) {
    throw stale('was made by another version of Kitsuform.');
  }
  if (saved.configDigest !== digestOf(config)) throw stale('was made from another policy.');
  if (!(now < Date.parse(saved.expiresAt))) throw stale('has expired.', 'plan.expired');
}

/** Check that the run is on the same instance and as the same user. */
export function checkSavedSession(saved: SavedPlan, session: Session): void {
  if (saved.host !== session.host) throw stale('was made for another instance.');
  if (saved.userId !== session.token.userId) throw stale('was made by another user.');
}

/** A text that two equal values share, whatever the order of their keys. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, held: unknown) =>
    typeof held === 'object' && held !== null && !Array.isArray(held)
      ? Object.fromEntries(Object.entries(held).sort(([left], [right]) => (left < right ? -1 : 1)))
      : held,
  );
}

/**
 * Refuse the whole file when planning again does not give exactly the saved
 * changes.
 */
export function compareSaved(saved: SavedPlan, fresh: BuiltPlan): void {
  if (!isComplete(fresh) || canonical(saved.groups) !== canonical(groupsOf(fresh))) {
    throw stale('no longer matches GitLab, so nothing was applied.', 'plan.stale');
  }
}
