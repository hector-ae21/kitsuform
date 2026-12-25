/** A local HTTP server that answers like GitLab, scripted by each test. */

import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { emptyResources, graphql, missing, resourceRoute } from './fake-resources.js';
import type { Label, Resources } from './fake-resources.js';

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
  body?: unknown;
  /** What a GraphQL request asks for. */
  operation?: 'query' | 'mutation';
}

function fixture(name: string): Attributes {
  const file = fileURLToPath(new URL(`../../../test/support/${name}.json`, import.meta.url));
  return JSON.parse(readFileSync(file, 'utf8')) as Attributes;
}

const VISIBILITY = ['private', 'internal', 'public'];

/** Settings with a fixed set of values, as GitLab checks them. */
const ENUMS: Readonly<Record<string, readonly string[]>> = {
  visibility: VISIBILITY,
  merge_method: ['merge', 'rebase_merge', 'ff'],
  squash_option: ['never', 'always', 'default_on', 'default_off'],
};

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
    user_id: 7,
  };
  user: Attributes = { username: 'group_2_bot_abc', bot: true };
  /** Answer a request in place of the fake, or `undefined` to let it answer. */
  force: (request: Received, count: number) => Forced | undefined = () => undefined;
  /** A write answered as a success that changes nothing. */
  ignore: (request: Received) => boolean = () => false;
  /** An answer that replaces the real one after the request was carried out. */
  lose: (request: Received) => Forced | undefined = () => undefined;
  /** The labels of each group, by full path. */
  readonly groupLabels = new Map<string, Label[]>();
  url = '';
  private readonly resources = new Map<unknown, Resources>();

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

  /** What a project holds besides its settings. */
  of(project: Attributes): Resources {
    let found = this.resources.get(project['id']);
    if (!found) {
      found = emptyResources();
      this.resources.set(project['id'], found);
    }
    return found;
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
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => this.handle(request, Buffer.concat(chunks).toString(), response));
  }

  private handle(request: IncomingMessage, text: string, response: ServerResponse): void {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    const body = text === '' ? undefined : (JSON.parse(text) as unknown);
    const path = url.pathname.slice(this.prefix.length);
    const isGraphql = path === '/api/graphql';
    const query = isGraphql ? String((body as { query: string }).query) : '';
    const received: Received = {
      method: request.method ?? '',
      path: isGraphql ? path : path.slice('/api/v4'.length),
      query: url.searchParams,
      ...(body === undefined ? {} : { body }),
      ...(isGraphql ? { operation: query.startsWith('mutation') ? 'mutation' : 'query' } : {}),
    };
    this.requests.push(received);
    const count = this.requests.filter((entry) => entry.path === received.path).length;
    const send = ({ status, body: answer, headers }: Forced): void => {
      response.writeHead(status, { 'content-type': 'application/json', ...headers });
      if (status === 204) response.end();
      else response.end(typeof answer === 'string' ? answer : JSON.stringify(answer ?? {}));
    };

    const forced = this.force(received, count);
    if (forced) return send(forced);
    if (request.headers['private-token'] !== TOKEN) {
      return send({ status: 401, body: { message: '401 Unauthorized' } });
    }
    const writes = isGraphql ? received.operation === 'mutation' : received.method !== 'GET';
    if (writes && !(this.tokenFacts['scopes'] as string[]).includes('api')) {
      return send({ status: 403, body: { message: 'insufficient_scope' } });
    }
    if (writes && this.ignore(received)) {
      const answer = isGraphql ? { data: { branchRuleUpdate: { errors: [] } } } : {};
      return send({ status: 200, body: answer });
    }
    const real = isGraphql
      ? graphql(this.byPath(), body as { query: string; variables: Attributes })
      : this.route(received, url);
    send(this.lose(received) ?? real);
  }

  private byPath(): ReadonlyMap<string, Resources> {
    return new Map(
      this.projects.map((project) => [String(project['path_with_namespace']), this.of(project)]),
    );
  }

  /** The labels a project inherits from the groups above it. */
  private inherited(project: Attributes): Label[] {
    const parts = String(project['path_with_namespace']).split('/');
    return parts.slice(1).flatMap((_, at) => {
      const path = parts.slice(0, at + 1).join('/');
      return this.groupLabels.get(path) ?? [];
    });
  }

  private route(received: Received, url: URL): Forced {
    const { method, path } = received;
    if (path === '/metadata') return { status: 200, body: this.metadata };
    if (path === '/personal_access_tokens/self') return { status: 200, body: this.tokenFacts };
    if (path === '/user') return { status: 200, body: this.user };

    const [, kind, id = '', child, key] = path.split('/');
    if (kind === 'projects') {
      const project = this.projects.find((entry) => String(entry['id']) === id);
      if (!project) return missing();
      if (child) {
        const found = resourceRoute(this.of(project), this.inherited(project), received, [
          child,
          key,
        ]);
        return 'list' in found ? this.page(found.list, url) : found;
      }
      if (method === 'PUT') return this.edit(project, received.body as Attributes);
      return method === 'GET' ? { status: 200, body: project } : missing();
    }
    const group = kind === 'groups' ? this.findGroup(decodeURIComponent(id)) : undefined;
    if (!group || method !== 'GET') return missing();
    if (!child) return { status: 200, body: group };
    const fullPath = String(group['full_path']);
    if (child === 'labels') return this.page(this.groupLabels.get(fullPath) ?? [], url);
    const below = this.projects.filter((project) =>
      String(project['path_with_namespace']).startsWith(`${fullPath}/`),
    );
    return this.page(below, url);
  }

  /** Edit a project: unknown keys are ignored and answered with success. */
  private edit(project: Attributes, sent: Attributes): Forced {
    const bad = (message: string): Forced => ({ status: 400, body: { message } });
    for (const [name, value] of Object.entries(sent)) {
      if (ENUMS[name] && !ENUMS[name].includes(String(value))) {
        return bad(`${name} does not have a valid value`);
      }
    }
    const namespace = this.findGroup(
      String((project['namespace'] as Attributes | undefined)?.['full_path']),
    );
    const visibility = sent['visibility'];
    if (
      typeof visibility === 'string' &&
      namespace &&
      VISIBILITY.indexOf(visibility) > VISIBILITY.indexOf(String(namespace['visibility']))
    ) {
      return bad('visibility is not allowed in this group');
    }
    const branchName = sent['default_branch'];
    if (typeof branchName === 'string' && !this.of(project).refs.includes(branchName)) {
      return bad(`Could not change HEAD: branch '${branchName}' does not exist`);
    }
    for (const [name, value] of Object.entries(sent)) {
      /** An instance without incoming email cannot enable Service Desk, yet answers success. */
      if (name === 'service_desk_enabled' && value === true) continue;
      if (name in project) project[name] = value;
    }
    return { status: 200, body: project };
  }

  private page(all: readonly unknown[], url: URL): Forced {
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
