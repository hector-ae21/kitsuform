/** A local HTTP server that answers like GitLab, scripted by each test. */

import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';

/** The token the fake accepts. */
export const TOKEN = 'token-of-the-fake-server-0123456789';

/** The secret GitLab puts inside projects and groups. */
export const RUNNERS_TOKEN = 'made-up-runners-token';

type Attributes = Record<string, unknown>;

/** A response a test forces. */
export interface Forced {
  status: number;
  body?: unknown;
  headers?: Record<string, string>;
}

/** What the server received. */
export interface Received {
  method: string;
  path: string;
  query: URLSearchParams;
}

function fixture(name: string): Attributes {
  const file = fileURLToPath(new URL(`../../../test/support/${name}.json`, import.meta.url));
  return JSON.parse(readFileSync(file, 'utf8')) as Attributes;
}

const PROJECT = fixture('gitlab-project');
const GROUP = fixture('gitlab-group');

/** The server and its contents. */
export class FakeGitLab {
  readonly requests: Received[] = [];
  readonly groups: Attributes[] = [];
  readonly projects: Attributes[] = [];
  pageSize = 100;
  metadata: Attributes = { version: '19.7.0', revision: 'abc', enterprise: false, plan: 'free' };
  tokenFacts: Attributes = {
    name: 'ci reader',
    scopes: ['read_api'],
    expires_at: null,
    active: true,
    revoked: false,
  };
  user: Attributes = { username: 'group_2_bot_abc', bot: true };
  /** Answer a request in place of the fake, or `undefined` to let it answer. */
  force: (request: Received, count: number) => Forced | undefined = () => undefined;
  url = '';

  private readonly server = createServer((request, response) => this.answer(request, response));
  private nextId = 1;

  constructor(readonly prefix = '') {}

  async start(): Promise<this> {
    await new Promise<void>((resolve) => this.server.listen(0, '127.0.0.1', resolve));
    const { port } = this.server.address() as AddressInfo;
    this.url = `http://127.0.0.1:${port}${this.prefix}`;
    return this;
  }

  async close(): Promise<void> {
    this.server.closeAllConnections();
    await new Promise((resolve) => this.server.close(resolve));
  }

  group(fullPath: string, attributes: Attributes = {}): Attributes {
    const group = {
      ...structuredClone(GROUP),
      id: this.nextId++,
      full_path: fullPath,
      visibility: 'public',
      ...attributes,
    };
    this.groups.push(group);
    return group;
  }

  /** Add a project, creating the groups above it. */
  project(fullPath: string, attributes: Attributes = {}, without: string[] = []): Attributes {
    const parts = fullPath.split('/');
    const namespace = parts.slice(0, -1).join('/');
    for (let length = 1; length < parts.length; length += 1) {
      const path = parts.slice(0, length).join('/');
      if (!this.findGroup(path)) this.group(path);
    }
    const project: Attributes = {
      ...structuredClone(PROJECT),
      id: this.nextId++,
      path: parts.at(-1),
      path_with_namespace: fullPath,
      namespace: { id: this.findGroup(namespace)?.['id'], full_path: namespace, kind: 'group' },
      ...attributes,
    };
    for (const key of without) delete project[key];
    this.projects.push(project);
    return project;
  }

  private findGroup(id: string): Attributes | undefined {
    return this.groups.find(
      (group) =>
        String(group['id']) === id || String(group['full_path']).toLowerCase() === id.toLowerCase(),
    );
  }

  private answer(request: IncomingMessage, response: ServerResponse): void {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    const received = {
      method: request.method ?? '',
      path: url.pathname.slice(`${this.prefix}/api/v4`.length),
      query: url.searchParams,
    };
    this.requests.push(received);
    const count = this.requests.filter((entry) => entry.path === received.path).length;
    const send = ({ status, body, headers }: Forced): void => {
      response.writeHead(status, { 'content-type': 'application/json', ...headers });
      response.end(typeof body === 'string' ? body : JSON.stringify(body ?? {}));
    };

    const forced = this.force(received, count);
    if (forced) return send(forced);
    if (request.headers['private-token'] !== TOKEN) {
      return send({ status: 401, body: { message: '401 Unauthorized' } });
    }
    if (received.method !== 'GET') return send({ status: 405 });
    send(this.route(received, url));
  }

  private route({ path }: Received, url: URL): Forced {
    const missing = { status: 404, body: { message: '404 Not Found' } };
    if (path === '/metadata') return { status: 200, body: this.metadata };
    if (path === '/personal_access_tokens/self') return { status: 200, body: this.tokenFacts };
    if (path === '/user') return { status: 200, body: this.user };

    const [, kind, id = '', child] = path.split('/');
    if (kind === 'projects') {
      const project = this.projects.find((entry) => String(entry['id']) === id);
      return project ? { status: 200, body: project } : missing;
    }
    const group = kind === 'groups' ? this.findGroup(decodeURIComponent(id)) : undefined;
    if (!group) return missing;
    if (!child) return { status: 200, body: group };
    return this.page(String(group['full_path']), url);
  }

  private page(group: string, url: URL): Forced {
    const all = this.projects.filter((project) =>
      String(project['path_with_namespace']).startsWith(`${group}/`),
    );
    const number = Number(url.searchParams.get('page') ?? '1');
    const size = Math.min(this.pageSize, Number(url.searchParams.get('per_page') ?? '20'));
    const headers: Record<string, string> = { 'x-total': String(all.length) };
    if (number * size < all.length) {
      const next = new URL(`${this.url}/api/v4${url.pathname.split('/api/v4')[1]}${url.search}`);
      next.searchParams.set('page', String(number + 1));
      headers['link'] = `<${next.href}>; rel="next"`;
    }
    return { status: 200, headers, body: all.slice((number - 1) * size, number * size) };
  }
}
