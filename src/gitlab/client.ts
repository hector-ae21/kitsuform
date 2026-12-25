/** HTTP access to the API. The only module that sends requests. */

import { setTimeout as delay } from 'node:timers/promises';
import { printable, redact } from '../report/format.js';
import type { ClientOptions, GitLabErrorKind, Query, Reader } from '../types/index.js';
import { GitLabError } from './errors.js';

/** Requests in flight at once when nothing says otherwise. */
export const DEFAULT_CONCURRENCY = 4;

const ATTEMPTS = 4;
const TIMEOUT_MS = 30_000;
const LONGEST_WAIT_MS = 60_000;
const FIRST_BACKOFF_MS = 500;
const RETRIED = new Set([429, 500, 502, 503, 504]);
const PER_PAGE = 100;
const MAX_PAGES = 10_000;
const MESSAGE_CAP = 200;

/** One successful answer. */
interface Answer {
  readonly body: unknown;
  readonly headers: Headers;
}

/** What each failure means to the person who reads it. */
const REASONS: Readonly<Record<GitLabErrorKind, string>> = {
  auth: 'GitLab rejected the token. Check that it is valid, not expired and for this instance',
  forbidden: 'the token is not allowed to read this. Check its role and scopes',
  'not-found': 'not found, or the token cannot see it. Check the path and the role of the token',
  'rate-limit': 'GitLab is limiting requests. Wait, or lower --concurrency',
  unavailable: 'GitLab could not be reached or failed. Try again later',
  invalid: 'GitLab refused the request',
  moved:
    'the project or group moved. Update the path in the policy, or the address of the instance',
  protocol: 'GitLab answered something unexpected',
};

/**
 * Create a read-only client. Only GET requests are ever sent; they are retried
 * on network errors, 429 and 5xx, and redirects are not followed.
 */
export function createClient(options: ClientOptions): Reader {
  const api = new URL(`${options.address.base}/api/v4`);
  const sleep = options.sleep ?? delay;
  const random = options.random ?? Math.random;
  const limit = limiter(options.concurrency ?? DEFAULT_CONCURRENCY);

  const fail = (
    kind: GitLabErrorKind,
    path: string,
    detail?: string,
    status?: number,
  ): GitLabError => {
    const extra = detail
      ? `: ${printable(redact(detail, [options.token])).slice(0, MESSAGE_CAP)}`
      : '';
    const code = status === undefined ? '' : ` (HTTP ${status})`;
    const message = `GET ${printable(path)}${code}: ${REASONS[kind]}${extra}.`;
    return new GitLabError(kind, path, message, status);
  };

  const attempt = async (url: URL): Promise<{ response: Response; text: string }> => {
    const response = await fetch(url, {
      method: 'GET',
      headers: { 'PRIVATE-TOKEN': options.token, accept: 'application/json' },
      redirect: 'manual',
      signal: AbortSignal.timeout(options.timeoutMs ?? TIMEOUT_MS),
    });
    return { response, text: await response.text() };
  };

  const backoff = (tries: number): number =>
    FIRST_BACKOFF_MS * 2 ** (tries - 1) * (0.5 + random() / 2);

  const request = async (url: URL): Promise<Answer> => {
    const path = url.pathname.slice(api.pathname.length);
    for (let tries = 1; ; tries += 1) {
      let answer: { response: Response; text: string };
      try {
        answer = await attempt(url);
      } catch (error) {
        if (tries >= ATTEMPTS) throw fail('unavailable', path, causeOf(error));
        await sleep(backoff(tries));
        continue;
      }
      const { response, text } = answer;
      const { status, headers } = response;
      if (RETRIED.has(status) && tries < ATTEMPTS) {
        await sleep(retryAfter(headers) ?? backoff(tries));
        continue;
      }
      if (status >= 300 && status < 400) throw fail('moved', path, undefined, status);
      if (!response.ok) throw fail(kindOf(status), path, messageOf(text), status);
      try {
        return { body: JSON.parse(text) as unknown, headers };
      } catch {
        throw fail('protocol', path, 'the body is not JSON', status);
      }
    }
  };

  const urlOf = (path: string, query: Query = {}): URL => {
    const url = new URL(`${api.href}${path}`);
    for (const [name, value] of Object.entries(query)) url.searchParams.set(name, String(value));
    return url;
  };

  /** Where the next page is, refusing to carry the token anywhere else. */
  const nextPage = (headers: Headers, current: URL, path: string): URL | undefined => {
    const links = (headers.get('link') ?? '').matchAll(/<([^>]*)>([^<]*)/g);
    for (const [, target, parameters] of links) {
      if (!/\brel="?next"?/.test(parameters ?? '')) continue;
      const next = new URL(target ?? '', current);
      if (next.origin === api.origin && next.pathname.startsWith(`${api.pathname}/`)) return next;
      throw fail(
        'protocol',
        path,
        'the next page is outside the API of this instance. Check the external URL of GitLab',
      );
    }
    return undefined;
  };

  const readPages = async (first: URL, path: string) => {
    const items: unknown[] = [];
    const seen = new Set<string>();
    let total: number | undefined;
    let url: URL | undefined = first;
    while (url) {
      if (seen.has(url.href) || seen.size >= MAX_PAGES) {
        throw fail('protocol', path, 'the pages do not end');
      }
      seen.add(url.href);
      const page: URL = url;
      const { body, headers } = await limit(() => request(page));
      if (!Array.isArray(body)) throw fail('protocol', path, 'the answer is not a list');
      items.push(...(body as unknown[]));
      const written = headers.get('x-total');
      if (written) total = Number(written);
      url = nextPage(headers, page, path);
    }
    return { items, complete: total === undefined || total === items.length };
  };

  return {
    async get(path, query) {
      return (await limit(() => request(urlOf(path, query)))).body;
    },
    async getAll(path, query) {
      const first = urlOf(path, { ...query, per_page: PER_PAGE });
      for (let pass = 0; pass < 2; pass += 1) {
        const { items, complete } = await readPages(first, path);
        if (complete) return items;
      }
      throw fail('protocol', path, 'the list changed while it was read. Run again');
    },
  };
}

/** Run at most `size` tasks at once, in the order they were asked for. */
function limiter(size: number): <T>(task: () => Promise<T>) => Promise<T> {
  let active = 0;
  const waiting: (() => void)[] = [];
  return async (task) => {
    if (active < size) active += 1;
    else await new Promise<void>((resolve) => waiting.push(resolve));
    try {
      return await task();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else active -= 1;
    }
  };
}

function kindOf(status: number): GitLabErrorKind {
  if (status === 401) return 'auth';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'not-found';
  if (status === 429) return 'rate-limit';
  return status >= 500 ? 'unavailable' : 'invalid';
}

/** The wait GitLab asked for, in milliseconds, capped. */
function retryAfter(headers: Headers): number | undefined {
  const written = headers.get('retry-after');
  if (!written) return undefined;
  const wait = /^\d+$/.test(written) ? Number(written) * 1000 : Date.parse(written) - Date.now();
  return Number.isNaN(wait) ? undefined : Math.min(Math.max(wait, 0), LONGEST_WAIT_MS);
}

/** The message of an error body, if it has one. */
function messageOf(text: string): string | undefined {
  try {
    const body = JSON.parse(text) as Record<string, unknown> | null;
    const message = body?.['message'] ?? body?.['error'];
    if (message === undefined) return undefined;
    return typeof message === 'string' ? message : JSON.stringify(message);
  } catch {
    return undefined;
  }
}

/** The short reason a request never got an answer. */
function causeOf(error: unknown): string {
  if (!(error instanceof Error)) return 'the request failed';
  if (error.name === 'TimeoutError') return 'the request timed out';
  const cause = error.cause as { code?: unknown } | undefined;
  return typeof cause?.code === 'string' ? cause.code : 'the request failed';
}
