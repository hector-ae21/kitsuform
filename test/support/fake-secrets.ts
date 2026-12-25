/**
 * Variables, webhooks and deploy keys in the fake server, answering as GitLab CE
 * 19.7 does: it repeats the value of a variable when it is written, keeps the
 * value of a hidden one to itself and never says the token of a webhook.
 */

import type { Forced, Received } from './fake-gitlab.js';
import type { Key, Resources } from './fake-resources.js';

type Body = Record<string, unknown>;

export interface Variable {
  key: string;
  value: string;
  environment_scope: string;
  variable_type: string;
  masked: boolean;
  hidden: boolean;
  protected: boolean;
  raw: boolean;
  description: string | null;
}

export interface Hook {
  id: number;
  url: string;
  token?: string;
  [attribute: string]: unknown;
}

let ids = 5000;
const nextId = (): number => (ids += 1);

/** A variable GitLab already has. */
export function heldVariable(
  key: string,
  value: string,
  attributes: Partial<Variable> = {},
): Variable {
  return {
    key,
    value,
    environment_scope: '*',
    variable_type: 'env_var',
    masked: false,
    hidden: false,
    protected: false,
    raw: false,
    description: null,
    ...attributes,
  };
}

/** A webhook GitLab already has. */
export function heldHook(url: string, attributes: Body = {}): Hook {
  return { id: nextId(), url, push_events: true, enable_ssl_verification: true, ...attributes };
}

const refused = (status: number, message: unknown): Forced => ({ status, body: { message } });
const missing = (): Forced => refused(404, '404 Not Found');

const unfit = (value: string, raw: boolean): boolean =>
  value.length < 8 || /\s/.test(value) || (!raw && value.includes('$'));

const shownVariable = (variable: Variable): Body => ({
  ...variable,
  value: variable.hidden ? null : variable.value,
});

function variableRoute(
  list: Variable[],
  { method, body, query }: Received,
  name: string | undefined,
): Forced | { list: unknown[] } {
  const sent = (body ?? {}) as Body;
  if (name === undefined && method === 'GET') return { list: list.map(shownVariable) };
  if (name === undefined && method === 'POST') {
    const hidden = sent['masked_and_hidden'] === true;
    const created = heldVariable(String(sent['key']), String(sent['value']), sent);
    delete (created as unknown as Body)['masked_and_hidden'];
    created.hidden = hidden;
    created.masked = hidden || created.masked;
    if (created.masked && unfit(created.value, created.raw)) {
      return refused(400, { value: ['is invalid'] });
    }
    const taken = list.some(
      (entry) => entry.key === created.key && entry.environment_scope === created.environment_scope,
    );
    if (taken) return refused(400, { key: ['has already been taken'] });
    list.push(created);
    return { status: 201, body: shownVariable(created) };
  }
  const filter = sent['filter'] as Body | undefined;
  const scope = query.get('filter[environment_scope]') ?? filter?.['environment_scope'];
  const at = list.findIndex(
    (entry) => entry.key === name && (scope === undefined || entry.environment_scope === scope),
  );
  const found = list[at];
  if (!found) return missing();
  if (method === 'DELETE') {
    list.splice(at, 1);
    return { status: 204 };
  }
  if (method !== 'PUT') return missing();
  const { filter: _, ...changes } = sent;
  const next = { ...found, ...changes } as Variable;
  if (found.hidden && changes['masked'] === false) {
    return refused(400, { base: ['cannot be changed for masked and hidden variables'] });
  }
  if (next.masked && unfit(next.value, next.raw)) return refused(400, { value: ['is invalid'] });
  list[at] = next;
  return { status: 200, body: shownVariable(next) };
}

const shownHook = ({ token, ...hook }: Hook): Body => ({
  ...hook,
  token_present: token !== undefined,
});

function hookRoute(
  list: Hook[],
  { method, body }: Received,
  name: string | undefined,
): Forced | { list: unknown[] } {
  const sent = (body ?? {}) as Hook;
  if (name === undefined && method === 'GET') return { list: list.map(shownHook) };
  if (name === undefined && method === 'POST') {
    const hook = { ...sent, id: nextId() };
    list.push(hook);
    return { status: 201, body: shownHook(hook) };
  }
  const at = list.findIndex((entry) => String(entry.id) === name);
  const found = list[at];
  if (!found) return missing();
  if (method === 'DELETE') {
    list.splice(at, 1);
    return { status: 204 };
  }
  Object.assign(found, sent);
  return { status: 200, body: shownHook(found) };
}

function keyRoute(
  state: Resources,
  { method, body }: Received,
  name: string | undefined,
): Forced | { list: unknown[] } {
  const sent = (body ?? {}) as Body;
  if (name === undefined && method === 'GET') return { list: state.keys };
  if (name === undefined && method === 'POST') {
    if (state.keys.some((entry) => entry.key === sent['key'])) {
      return refused(400, { fingerprint_sha256: ['has already been taken'] });
    }
    const key: Key = {
      id: nextId(),
      title: String(sent['title']),
      key: String(sent['key']),
      can_push: sent['can_push'] === true,
    };
    state.keys.push(key);
    return { status: 201, body: key };
  }
  const at = state.keys.findIndex((entry) => String(entry.id) === name);
  const found = state.keys[at];
  if (!found) return missing();
  if (method === 'DELETE') {
    state.keys.splice(at, 1);
    for (const branch of state.branches) {
      branch.push_access_levels = branch.push_access_levels.filter(
        (entry) => entry.deploy_key_id !== found.id,
      );
    }
    return { status: 204 };
  }
  found.can_push = sent['can_push'] === true;
  return { status: 200, body: found };
}

/** One request about a variable, a webhook or a deploy key, or `undefined` for anything else. */
export function secretRoute(
  state: Resources,
  received: Received,
  [family, name]: readonly (string | undefined)[],
): Forced | { list: unknown[] } | undefined {
  const key = name === undefined ? undefined : decodeURIComponent(name);
  if (family === 'variables') return variableRoute(state.variables, received, key);
  if (family === 'hooks') return hookRoute(state.hooks, received, key);
  if (family === 'deploy_keys') return keyRoute(state, received, key);
  return undefined;
}
