/** Facts about the instance and about the token in use. */

import { KitsuformError } from '../errors.js';
import { GitLabError } from './errors.js';
import { printable } from '../report/format.js';
import type { Instance, Reader, TokenFacts, TokenKind, Warning } from '../types/index.js';
import { record } from './body.js';
import { MINIMUM_GITLAB_VERSION } from './minimum-version.js';

const DAY_MS = 86_400_000;
const WARNING_DAYS = 14;
/** The scopes of which a token needs one to read; `apply` needs `api`. */
export const READ_SCOPES: readonly string[] = ['read_api', 'api'];

/**
 * Read the version, edition and plan. GitLab answers `/metadata` with `null` and
 * success when its own query for it fails, so that answer is asked for again.
 *
 * @throws GitLabError when the answer holds no data twice.
 */
export async function readInstance(reader: Reader): Promise<Instance> {
  const answer = (await reader.get('/metadata')) ?? (await reader.get('/metadata'));
  if (answer === null) {
    const why = 'GitLab answered without data, which it does when its own query fails. Run again.';
    throw new GitLabError('protocol', '/metadata', `GET /metadata: ${why}`);
  }
  const body = record(answer, '/metadata');
  const version = String(body['version'] ?? 'unknown');
  const enterprise = body['enterprise'];
  const edition =
    enterprise === true || version.endsWith('-ee') ? 'EE' : enterprise === false ? 'CE' : 'unknown';
  const plan = body['plan'];
  return { version, edition, ...(typeof plan === 'string' && plan ? { tier: plan } : {}) };
}

const numbers = (version: string): number[] | undefined =>
  /^(\d+)\.(\d+)\.(\d+)/.exec(version)?.slice(1).map(Number);

/** Whether a version is older than another. One that cannot be read is not. */
export function olderThan(version: string, needed: string): boolean {
  const held = numbers(version);
  const wanted = numbers(needed)!;
  const differs = held?.findIndex((part, at) => part !== wanted[at]) ?? -1;
  return differs >= 0 && held![differs]! < wanted[differs]!;
}

/** Whether a version is older than another, or cannot be read and so may be. */
export function mayBeOlderThan(version: string, needed: string): boolean {
  return numbers(version) === undefined || olderThan(version, needed);
}

/**
 * A warning when the instance is older than the oldest supported version. A
 * version that cannot be read gives none.
 */
export function versionWarning({ version }: Instance): Warning | undefined {
  if (!olderThan(version, MINIMUM_GITLAB_VERSION)) return undefined;
  return {
    code: 'instance.unsupported-version',
    message: `GitLab ${printable(version)} is older than ${MINIMUM_GITLAB_VERSION}, the oldest version Kitsuform supports.`,
  };
}

/**
 * Read the facts of the token, and require one that is active and can read.
 *
 * @throws KitsuformError when it is revoked, inactive, or has neither `read_api` nor `api`.
 */
export async function readToken(reader: Reader): Promise<TokenFacts> {
  const path = '/personal_access_tokens/self';
  const body = record(await reader.get(path), path);
  if (body['revoked'] === true || body['active'] === false) {
    throw new KitsuformError(
      'The token is revoked or no longer active. Create a new one.',
      'auth.inactive',
      3,
    );
  }
  const scopes = Array.isArray(body['scopes']) ? body['scopes'].map(String) : [];
  if (!scopes.some((scope) => READ_SCOPES.includes(scope))) {
    throw new KitsuformError(
      'The token cannot read the API. Use a token with the "read_api" scope.',
      'auth.scope',
      3,
    );
  }
  const expires = body['expires_at'];
  return {
    name: String(body['name'] ?? ''),
    userId: Number(body['user_id']),
    scopes,
    expiresAt: typeof expires === 'string' ? expires : null,
  };
}

/** A warning when the token expires within two weeks. */
export function expiryWarning(token: TokenFacts, now: number): Warning | undefined {
  if (token.expiresAt === null) return undefined;
  const left = Date.parse(token.expiresAt) - now;
  if (!(left <= WARNING_DAYS * DAY_MS)) return undefined;
  return {
    code: 'auth.expiring',
    message: `The token expires on ${printable(token.expiresAt)}. Create a new one soon.`,
  };
}

/** Whether the token is personal or belongs to the bot user of a project or group. */
export async function readTokenKind(reader: Reader): Promise<TokenKind> {
  const user = record(await reader.get('/user'), '/user');
  if (user['bot'] === false) return 'personal';
  if (user['bot'] !== true) return 'unknown';
  const name = String(user['username'] ?? '');
  if (name.startsWith('project_')) return 'project';
  return name.startsWith('group_') ? 'group' : 'bot';
}
