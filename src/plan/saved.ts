/** A plan in a file: written by `plan --out`, checked against reality by `apply --plan`. */

import { createHash, randomBytes } from 'node:crypto';
import { lstatSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { canonical } from '../canonical.js';
import { KitsuformError } from '../errors.js';
import { readCapped } from '../files.js';
import { concealIn } from '../report/conceal.js';
import { escapeJson, quote, redact } from '../report/format.js';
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
  return plan.groups.map(({ outcome, id, groups, projects }) => {
    const pins = new Map(
      [...groups, ...projects]
        .flatMap((target) => target.parts.flatMap((part) => part.planned))
        .flatMap(({ change, pinned }) => (pinned?.length ? [[change.id, pinned] as const] : [])),
    );
    const changes = (outcome.result?.changes ?? []).map((change) => {
      const identity = pins.get(change.id);
      return identity ? { ...change, identity } : change;
    });
    return { path: outcome.group, id: id ?? 0, changes, blocked: outcome.result?.blocked ?? [] };
  });
}

/** Whether an id of a change is that of a person or a group. */
const personal = (pin: string): boolean => /^[a-z.]+\.(user|group):/.test(pin);

/**
 * The fresh groups as a saved plan can vouch for them: a change saved without
 * identity is compared without one only when it names no person nor group.
 */
function comparable(saved: SavedPlan, fresh: BuiltPlan): SavedPlan['groups'] {
  const bare = new Set(
    saved.groups.flatMap(({ changes }) =>
      changes.flatMap(({ id, identity }) => (identity ? [] : [id])),
    ),
  );
  return groupsOf(fresh).map((group) => ({
    ...group,
    changes: group.changes.map((change) => {
      const { identity, ...rest } = change;
      return bare.has(change.id) && !identity?.some(personal) ? rest : change;
    }),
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
      ...(selectors.rotateSecrets ? { rotateSecrets: true } : {}),
    },
    groups: groupsOf(plan),
  };
}

/**
 * Write a plan with mode `0600`. An existing path is only replaced when it is a
 * regular file, and a plan whose texts hold the token or a value read from the
 * environment is not written.
 *
 * @throws KitsuformError when it cannot be written.
 */
export function writeSavedPlan(
  path: string,
  plan: SavedPlan,
  token: string,
  secrets: readonly string[] = [],
): void {
  const refuse = (why: string): never => {
    throw new KitsuformError(`Cannot save the plan to ${quote(path)}: ${why}.`, 'plan.unwritable');
  };
  const content = escapeJson(`${JSON.stringify(plan, null, 2)}\n`);
  if (redact(content, [token]) !== content) {
    refuse('a text that GitLab or the policy holds contains the token. Remove it from there');
  }
  if (canonical(concealIn(plan, secrets)) !== canonical(plan)) {
    refuse('a text that GitLab or the policy holds contains a value read from the environment');
  }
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

/**
 * Refuse the whole file when planning again does not give exactly the saved
 * changes and blocked differences.
 */
export function compareSaved(saved: SavedPlan, fresh: BuiltPlan): void {
  if (!isComplete(fresh) || canonical(saved.groups) !== canonical(comparable(saved, fresh))) {
    throw stale('no longer matches GitLab, so nothing was applied.', 'plan.stale');
  }
}
