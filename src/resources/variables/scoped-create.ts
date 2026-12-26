/**
 * Creating a variable of a group with an environment scope where GitLab may
 * drop the scope and give the value to every environment. The real value is
 * only sent once GitLab is seen to hold the scope.
 */

import { randomBytes } from 'node:crypto';
import { record } from '../../gitlab/body.js';
import { quote } from '../../report/format.js';
import type { Reader, ScopedCreation, WriteFailure, Writer } from '../../types/index.js';
import { attempt } from '../write.js';

/** What became of a placeholder that had to go. */
type Removal = 'removed' | 'shared' | 'failed';

/**
 * Delete the variable at a scope, unless the group also holds the key under
 * another one: a GitLab that does not apply the scope filter could then delete
 * that other variable.
 */
async function remove(
  reader: Reader,
  writer: Writer,
  { base, key }: ScopedCreation,
  scope: string,
): Promise<Removal> {
  let shared = false;
  const unread = await attempt(async () => {
    for (const item of await reader.getAll(base)) {
      const body = record(item, base);
      if (body['key'] !== key) continue;
      shared ||= String(body['environment_scope'] ?? '*') !== scope;
    }
  });
  if (unread) return 'failed';
  if (shared) return 'shared';
  const failure = await attempt(() =>
    writer.delete(`${base}/${encodeURIComponent(key)}`, { 'filter[environment_scope]': scope }),
  );
  return failure ? 'failed' : 'removed';
}

/** Why a placeholder is still there, when it is not because its deletion failed. */
const because = (removal: Removal): string =>
  removal === 'shared'
    ? ' It was not deleted, because the group holds the key under another scope too.'
    : '';

/** Naming a placeholder that somebody has to remove. */
const named = (key: string, scope: string, removal: Removal): string =>
  `The variable ${quote(key)} with scope ${quote(scope)} holds a placeholder and no real value: remove it.${because(removal)}`;

/**
 * What to say after the creation got no readable answer. A variable that is
 * certainly the placeholder of this creation is deleted: one that holds its
 * value, or one without a readable value at the scope asked for.
 */
async function lost(
  reader: Reader,
  writer: Writer,
  creation: ScopedCreation,
  placeholder: string,
): Promise<string> {
  const { base, key, environment } = creation;
  const places = `${quote(environment)} or "*"`;
  const found: { scope: string; value: unknown }[] = [];
  const unread = await attempt(async () => {
    for (const item of await reader.getAll(base)) {
      const body = record(item, base);
      const scope = String(body['environment_scope'] ?? '*');
      if (body['key'] === key && (scope === environment || scope === '*')) {
        found.push({ scope, value: body['value'] });
      }
    }
  });
  if (unread) {
    return `The variable may exist holding a placeholder, with scope ${places}: remove it before applying again.`;
  }
  if (found.length === 0) return `GitLab holds no ${quote(key)} with scope ${places}.`;
  const said: string[] = [];
  for (const { scope, value } of found) {
    const ours = value === placeholder || (typeof value !== 'string' && scope === environment);
    const held = `GitLab holds ${quote(key)} with scope ${quote(scope)}`;
    if (!ours) {
      said.push(`${held}; if it was not there before, it holds a placeholder: remove it.`);
      continue;
    }
    const removal = await remove(reader, writer, creation, scope);
    said.push(
      removal === 'removed'
        ? `${held}; it held the placeholder and was removed.`
        : named(key, scope, removal),
    );
  }
  return said.join(' ');
}

/**
 * Create the variable with a random placeholder, check the scope GitLab answers
 * and only then write the real value. A placeholder that cannot receive the
 * value is deleted, so that the next plan creates the variable again.
 *
 * @returns What went wrong, never as an uncertain failure, or `undefined`.
 */
export async function createWithProvenScope(
  { reader, writer }: { readonly reader: Reader; readonly writer: Writer },
  creation: ScopedCreation,
): Promise<WriteFailure | undefined> {
  const { base, key, environment, body, value } = creation;
  const path = `${base}/${encodeURIComponent(key)}`;
  const placeholder = `kitsuform-placeholder-${randomBytes(16).toString('hex')}`;
  let scope: unknown;
  const created = await attempt(async () => {
    const answer = await writer.post(base, {
      ...body,
      key,
      value: placeholder,
      environment_scope: environment,
    });
    scope = record(answer, base)['environment_scope'];
  });
  if (created) {
    if (!created.uncertain) return created;
    const found = await lost(reader, writer, creation, placeholder);
    const message = `${created.message} The real value was never sent. ${found}`;
    return { code: created.code, message };
  }

  if (scope !== environment) {
    const given = typeof scope === 'string' ? scope : '*';
    const removal = await remove(reader, writer, creation, given);
    const left =
      removal === 'removed'
        ? 'The placeholder created to find this out was removed.'
        : named(key, given, removal);
    return {
      code: 'verify.mismatch',
      message: `GitLab gave the variable the scope ${quote(given)} instead of ${quote(environment)}, so the real value was never sent. ${left}`,
    };
  }

  const written = await attempt(() =>
    writer.put(path, { value, filter: { environment_scope: environment } }),
  );
  if (!written) return undefined;
  const removal = await remove(reader, writer, creation, environment);
  const left =
    removal === 'removed'
      ? 'The placeholder was removed, so the next apply creates the variable again.'
      : `The variable may hold a placeholder: remove it, or apply again with --rotate-secrets.${because(removal)}`;
  return {
    code: written.code,
    message: `${written.message} The real value could not be written. ${left}`,
  };
}
