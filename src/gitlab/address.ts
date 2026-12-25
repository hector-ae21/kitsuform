/** Which instance receives the token. A policy file never decides it. */

import { KitsuformError } from '../errors.js';
import { quote } from '../report/format.js';
import type { Address } from '../types/index.js';

/** Where requests go when nothing else says. */
const DEFAULT_HOST = 'https://gitlab.com';

/** Hosts that may be reached without TLS. */
const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * Validate an instance address.
 *
 * @param text - The address, such as `https://gitlab.example.com/gitlab`.
 * @param source - Where it was written, for the message.
 * @throws KitsuformError when it is not an `https` address, or carries credentials, a query or a fragment.
 */
export function parseAddress(text: string, source: string): Address {
  const refuse = (why: string): never => {
    throw new KitsuformError(
      `The address in ${source} ${why}. Use an address such as ${DEFAULT_HOST}.`,
      'usage.invalid-host',
    );
  };
  let url: URL;
  try {
    url = new URL(text.trim());
  } catch {
    return refuse('is not a URL');
  }
  if (url.username || url.password) refuse('must not contain credentials');
  if (/[?#]/.test(text)) refuse('must not have a query or a fragment');
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && LOOPBACK.has(url.hostname))) {
    refuse('must use https; http is accepted only for localhost');
  }
  return { base: `${url.origin}${url.pathname.replace(/\/+$/, '')}` };
}

/**
 * The address of a run: the given one, else `KITSUFORM_HOST`, else
 * `CI_SERVER_URL`, else gitlab.com.
 *
 * @param host - What `--host` gave.
 * @param env - The environment.
 */
export function resolveAddress(
  host: string | undefined,
  env: Readonly<Record<string, string | undefined>>,
): Address {
  if (host !== undefined) return parseAddress(host, '--host');
  for (const name of ['KITSUFORM_HOST', 'CI_SERVER_URL']) {
    const value = env[name];
    if (value) return parseAddress(value, name);
  }
  return parseAddress(DEFAULT_HOST, 'the default');
}

/**
 * Check the `host` statements of a policy against the address of the run.
 *
 * @throws KitsuformError when one of them names another instance.
 */
export function checkHostStatements(hosts: readonly string[], address: Address): void {
  for (const host of hosts) {
    const stated = parseAddress(host, 'the "host" key of the policy').base;
    if (stated === address.base) continue;
    throw new KitsuformError(
      `The policy is for ${quote(stated)} and this run would use ${quote(address.base)}. ` +
        `If the policy is right, pass --host ${quote(stated)}.`,
      'config.host-mismatch',
    );
  }
}
