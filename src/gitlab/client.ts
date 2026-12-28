/** HTTP access to the API. The only module that sends requests. */

import { setTimeout as delay } from 'node:timers/promises';
import { printable, redact } from '../report/format.js';
import type { ClientOptions, GitLabErrorKind, Query, Reader, Writer } from '../types/index.js';
import { ALREADY_TAKEN, GitLabError } from './errors.js';

/** Requests in flight at once when nothing says otherwise. */
export const DEFAULT_CONCURRENCY = 4;
/** The most requests in flight a connection may ask for. */
export const MAX_CONCURRENCY = 16;

const ATTEMPTS = 4;
const TIMEOUT_MS = 30_000;
const LONGEST_WAIT_MS = 60_000;
const FIRST_BACKOFF_MS = 500;
const RETRIED = new Set([429, 500, 502, 503, 504]);
const PER_PAGE = 100;
const MAX_PAGES = 10_000;
const MESSAGE_CAP = 200;

/** Paths whose answers may repeat a secret, so what GitLab says there is never quoted. */
const SEALED = /\/(?:variables|hooks|deploy_keys)(?:\/|$)/;
/** What GitLab may say there that is repeated, in words that hold nothing of it. */
const SAFE_DETAILS: readonly (readonly [RegExp, string])[] = [
  [/has already been taken/i, ALREADY_TAKEN],
  [/is invalid/i, 'it says that a value is invalid'],
];

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** One successful answer. */
interface Answer {
  readonly body: unknown;
  readonly headers: Headers;
}

/** What each failure means to the person who reads it. */
const REASONS: Readonly<Record<GitLabErrorKind, string>> = {
  auth: 'GitLab rejected the token. Check that it is valid, not expired and for this instance',
  forbidden: 'the token is not allowed to do this. Check its role and scopes',
  'not-found': 'not found, or the token cannot see it. Check the path and the role of the token',
  'rate-limit': 'GitLab is limiting requests. Wait, or lower --concurrency',
  unavailable: 'GitLab could not be reached or failed. Try again later',
  invalid: 'GitLab refused the request',
  moved:
    'the project or group moved. Update the path in the policy, or the address of the instance',
  protocol: 'GitLab answered something unexpected',
};

/** What a reader and a writer share: one request, and the words for its failure. */
function transport(options: ClientOptions) {
  const fail = (
    method: Method,
    kind: GitLabErrorKind,
    path: string,
    detail?: string,
    status?: number,
  ): GitLabError => {
    const said =
      detail && SEALED.test(path)
        ? SAFE_DETAILS.find(([pattern]) => pattern.test(detail))?.[1]
        : detail;
    const secrets = [options.token, ...(options.secrets ?? [])];
    const extra = said ? `: ${printable(redact(said, secrets)).slice(0, MESSAGE_CAP)}` : '';
    const code = status === undefined ? '' : ` (HTTP ${status})`;
    const message = `${method} ${printable(path)}${code}: ${REASONS[kind]}${extra}.`;
    return new GitLabError(kind, path, message, status);
  };

  const send = async (method: Method, url: URL, body?: unknown) => {
    const response = await fetch(url, {
      method,
      headers: {
        'PRIVATE-TOKEN': options.token,
        accept: 'application/json',
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      redirect: 'manual',
      signal: AbortSignal.timeout(options.timeoutMs ?? TIMEOUT_MS),
    });
    return { response, text: await response.text() };
  };

  /** Turn an answer into its body, or throw what it means. */
  const read = (
    method: Method,
    path: string,
    { response, text }: { response: Response; text: string },
  ): Answer => {
    const { status, headers } = response;
    if (status >= 300 && status < 400) throw fail(method, 'moved', path, undefined, status);
    if (!response.ok) throw fail(method, kindOf(status), path, messageOf(text), status);
    if (status === 204) return { body: undefined, headers };
    try {
      return { body: JSON.parse(text) as unknown, headers };
    } catch {
      throw fail(method, 'protocol', path, 'the body is not JSON', status);
    }
  };

  /**
   * The URL of a path below a root. A path that would resolve to another one,
   * such as one with a `..` segment, is refused before anything is sent.
   */
  const locate = (method: Method, root: string, path: string): URL => {
    const url = new URL(`${root}${path}`);
    if (url.pathname === `${new URL(root).pathname}${path}`) return url;
    const why = 'the request would reach another address. A name cannot be "." or ".."';
    throw fail(method, 'invalid', path, why);
  };

  return { fail, send, read, locate };
}

/**
 * Create a read-only client. Only GET requests are ever sent; they are retried
 * on network errors, 429 and 5xx, and redirects are not followed.
 */
export function createClient(options: ClientOptions): Reader {
  const api = new URL(`${options.address.base}/api/v4`);
  const { fail, send, read, locate } = transport(options);
  const sleep = options.sleep ?? delay;
  const limit = limiter(options.concurrency ?? DEFAULT_CONCURRENCY);

  const backoff = backoffOf(options);

  const request = async (url: URL): Promise<Answer> => {
    const path = url.pathname.slice(api.pathname.length);
    for (let tries = 1; ; tries += 1) {
      let answer: { response: Response; text: string };
      try {
        answer = await send('GET', url);
      } catch (error) {
        if (tries >= ATTEMPTS) throw fail('GET', 'unavailable', path, causeOf(error));
        await sleep(backoff(tries));
        continue;
      }
      const { status, headers } = answer.response;
      if (RETRIED.has(status) && tries < ATTEMPTS) {
        await sleep(retryAfter(headers) ?? backoff(tries));
        continue;
      }
      return read('GET', path, answer);
    }
  };

  const urlOf = (path: string, query: Query = {}): URL => {
    const url = locate('GET', api.href, path);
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
        'GET',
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
        throw fail('GET', 'protocol', path, 'the pages do not end');
      }
      seen.add(url.href);
      const page: URL = url;
      const { body, headers } = await limit(() => request(page));
      if (!Array.isArray(body)) throw fail('GET', 'protocol', path, 'the answer is not a list');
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
      throw fail('GET', 'protocol', path, 'the list changed while it was read. Run again');
    },
  };
}

/**
 * Create the client that changes things. A request is sent again only after a
 * 429, which says that GitLab did not do it: after a network error or a 5xx
 * nobody knows whether it was applied.
 */
export function createWriter(options: ClientOptions): Writer {
  const { base } = options.address;
  const { fail, send, read, locate } = transport(options);
  const sleep = options.sleep ?? delay;
  const backoff = backoffOf(options);

  const write = async (
    method: Method,
    path: string,
    root: string,
    below: string,
    body?: unknown,
    query: Query = {},
  ) => {
    const url = locate(method, root, below);
    for (const [name, value] of Object.entries(query)) url.searchParams.set(name, String(value));
    for (let tries = 1; ; tries += 1) {
      let answer: { response: Response; text: string };
      try {
        answer = await send(method, url, body);
      } catch (error) {
        throw fail(method, 'unavailable', path, causeOf(error));
      }
      const { status, headers } = answer.response;
      if (status !== 429 || tries >= ATTEMPTS) return read(method, path, answer).body;
      const wait = retryAfter(headers) ?? backoff(tries);
      options.waiting?.(
        `GitLab is limiting requests. Waiting ${Math.ceil(wait / 1000)} seconds to send ${method} ${printable(path)} again.`,
      );
      await sleep(wait);
    }
  };
  const rest = (method: Method, path: string, body?: unknown, query?: Query) =>
    write(method, path, `${base}/api/v4`, path, body, query);

  const graphql = async (query: string, variables: Record<string, unknown>) => {
    const path = '/api/graphql';
    const answer = await write('POST', path, `${base}${path}`, '', { query, variables });
    const { data, errors } = (answer ?? {}) as { data?: unknown; errors?: { message?: unknown }[] };
    if (errors?.length) {
      const detail = errors.map((error) => String(error.message)).join('; ');
      throw fail('POST', 'invalid', path, detail);
    }
    return data;
  };

  return {
    post: (path, body) => rest('POST', path, body),
    put: (path, body) => rest('PUT', path, body),
    patch: (path, body) => rest('PATCH', path, body),
    delete: async (path, query) => {
      await rest('DELETE', path, undefined, query);
    },
    query: graphql,
    mutate: graphql,
  };
}

/** The wait before another attempt, longer each time and not the same for all. */
function backoffOf({ random = Math.random }: ClientOptions): (tries: number) => number {
  return (tries) => FIRST_BACKOFF_MS * 2 ** (tries - 1) * (0.5 + random() / 2);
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
