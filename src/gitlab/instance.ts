/** Facts about the instance and about the token in use. */

import { KitsuformError } from '../errors.js';
import { printable } from '../report/format.js';
import type { Instance, Reader, TokenFacts, TokenKind } from '../types/index.js';
import { record } from './body.js';

const DAY_MS = 86_400_000;
const WARNING_DAYS = 14;
const READ_SCOPES = ['read_api', 'api'];

/** Read the version, edition and plan. */
export async function readInstance(reader: Reader): Promise<Instance> {
  const body = record(await reader.get('/metadata'), '/metadata');
  const version = String(body['version'] ?? 'unknown');
  const enterprise = body['enterprise'];
  const edition =
    enterprise === true || version.endsWith('-ee') ? 'EE' : enterprise === false ? 'CE' : 'unknown';
  const plan = body['plan'];
  return { version, edition, ...(typeof plan === 'string' && plan ? { tier: plan } : {}) };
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
export function expiryWarning(token: TokenFacts, now: number): string | undefined {
  if (token.expiresAt === null) return undefined;
  const left = Date.parse(token.expiresAt) - now;
  if (!(left <= WARNING_DAYS * DAY_MS)) return undefined;
  return `The token expires on ${printable(token.expiresAt)}. Create a new one soon.`;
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
