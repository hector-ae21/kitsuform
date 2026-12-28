/** Opening a checked connection: address, then token, then requests. */

import { TOKEN_VARIABLES } from '../config/secrets.js';
import { KitsuformError } from '../errors.js';
import { resolveAddress } from '../gitlab/address.js';
import { createClient, DEFAULT_CONCURRENCY, MAX_CONCURRENCY } from '../gitlab/client.js';
import { expiryWarning, readInstance, readToken, versionWarning } from '../gitlab/instance.js';
import type { Address, ClientOptions, Session, SessionConnection } from '../types/index.js';

/** The usable token of a connection. */
function tokenOf(
  connection: SessionConnection,
  env: Readonly<Record<string, string | undefined>>,
): string {
  const found = connection.token ?? TOKEN_VARIABLES.map((name) => env[name]).find((value) => value);
  const token = found?.trim();
  if (!token) {
    throw new KitsuformError(
      `No token. Set ${TOKEN_VARIABLES.join(' or ')} to an access token with the "read_api" scope.`,
      'auth.missing',
      3,
    );
  }
  if (!/^[\x21-\x7e]{8,}$/.test(token)) {
    throw new KitsuformError(
      'The token is too short or has spaces or other characters a token cannot have. Set it again.',
      'auth.malformed',
      3,
    );
  }
  return token;
}

/** Refuse a number of requests at once that would never let one start, or is too many. */
function checkConcurrency(concurrency = DEFAULT_CONCURRENCY): void {
  if (Number.isInteger(concurrency) && concurrency >= 1 && concurrency <= MAX_CONCURRENCY) return;
  throw new KitsuformError(
    `"concurrency" must be a whole number from 1 to ${MAX_CONCURRENCY}.`,
    'usage.invalid-value',
  );
}

/**
 * Connect, check the token and read what the instance is.
 *
 * @param connection - Where to connect and with what.
 * @param check - Run with the address before the token is even looked for.
 * @param writes - Require a token that can write.
 * @throws KitsuformError when the concurrency, the address or the token is refused.
 */
export async function openSession(
  connection: SessionConnection,
  check: (address: Address) => void = () => {},
  writes = false,
): Promise<Session> {
  const { concurrency } = connection;
  checkConcurrency(concurrency);
  const env = connection.env ?? process.env;
  const address = resolveAddress(connection.host, env);
  check(address);
  const secrets = connection.secrets ?? [];
  const client: ClientOptions = {
    address,
    secrets,
    token: tokenOf(connection, env),
    ...(concurrency === undefined ? {} : { concurrency }),
  };
  const reader = createClient(client);
  const token = await readToken(reader);
  if (writes && !token.scopes.includes('api')) {
    throw new KitsuformError(
      'The token can only read. "apply" needs a token with the "api" scope.',
      'auth.scope',
      3,
    );
  }
  const instance = await readInstance(reader);
  const warning = expiryWarning(token, (connection.now ?? Date.now)());
  const warnings = [warning, versionWarning(instance)].filter((found) => found !== undefined);
  connection.warnings?.push(...warnings);
  return { host: address.base, env, secrets, reader, instance, token, client, warnings };
}
