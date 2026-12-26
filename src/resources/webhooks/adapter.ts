/**
 * Webhooks of a group or project. A webhook is the one with exactly its URL,
 * which reports show without what may be secret in it.
 */

import { shownSource } from '../../config/secrets.js';
import { record } from '../../gitlab/body.js';
import { GitLabError } from '../../gitlab/errors.js';
import { mayBeOlderThan } from '../../gitlab/instance.js';
import { isUnlicensed } from '../premium.js';
import { quote } from '../../report/format.js';
import type {
  Blocked,
  Planned,
  Reader,
  ResourceAdapter,
  Target,
  WebhookRule,
  WriteFailure,
} from '../../types/index.js';
import { blockedOf, changeOf } from '../change.js';
import type { SecretOptions } from '../variables/adapter.js';
import { attempt } from '../write.js';
import { EVENT_SINCE, WEBHOOK_EVENTS } from './events.js';
import { shownUrl } from './url.js';

/** A declared webhook as GitLab holds it. */
export interface HeldHook {
  readonly id: number;
  readonly url: string;
  readonly events: readonly string[];
  readonly branchFilter: string;
  readonly ssl: boolean;
  /** `undefined` when GitLab does not say. */
  readonly hasToken: boolean | undefined;
}

/** The declared webhooks, or that the instance has none for this kind of target. */
export interface HookState {
  readonly hooks: readonly HeldHook[];
  readonly unavailable: boolean;
}

/** What a change of a webhook needs. The token is read again when it is written. */
export interface HookWrite {
  readonly rule: WebhookRule;
  readonly id?: number;
  readonly writesToken: boolean;
}

const family = 'webhooks';

const pathOf = ({ kind, resource }: Target): string => `/${kind}s/${resource.id}/hooks`;

const eventsOf = (wanted: readonly string[]): string[] =>
  Object.keys(WEBHOOK_EVENTS).filter((name) => wanted.includes(name));

/** The declared webhooks as GitLab holds them now. */
async function listHooks(reader: Reader, target: Target): Promise<HookState> {
  const declared = new Set((target.policy.webhooks ?? []).map((rule) => rule.url));
  if (declared.size === 0) return { hooks: [], unavailable: false };
  const path = pathOf(target);
  let items: unknown[];
  try {
    items = await reader.getAll(path);
  } catch (error) {
    const gone = error instanceof GitLabError && error.kind === 'not-found';
    if (!gone || target.kind !== 'group') throw error;
    return { hooks: [], unavailable: true };
  }
  const hooks = items.flatMap((item) => {
    const body = record(item, path);
    const url = String(body['url']);
    if (!declared.has(url)) return [];
    const events = Object.entries(WEBHOOK_EVENTS)
      .filter(([, attribute]) => body[attribute] === true)
      .map(([name]) => name);
    return [
      {
        id: Number(body['id']),
        url,
        events,
        branchFilter: String(body['push_events_branch_filter'] ?? ''),
        ssl: body['enable_ssl_verification'] !== false,
        hasToken: typeof body['token_present'] === 'boolean' ? body['token_present'] : undefined,
      },
    ];
  });
  return { hooks, unavailable: false };
}

/** What is compared and shown of a webhook besides its URL and its token. */
interface Facts {
  readonly events: readonly string[];
  readonly branch_filter: string;
  readonly ssl_verification: boolean;
}

const factsOf = ({ events, branchFilter, ssl }: HeldHook): Facts => ({
  events,
  branch_filter: branchFilter,
  ssl_verification: ssl,
});

function wanted(rule: WebhookRule, current: HeldHook | undefined): Facts {
  return {
    events: rule.events ? eventsOf(rule.events) : (current?.events ?? ['push']),
    branch_filter: rule.branch_filter ?? current?.branchFilter ?? '',
    ssl_verification: rule.ssl_verification ?? current?.ssl ?? true,
  };
}

const sameFacts = (left: Facts, right: Facts): boolean =>
  left.events.join() === right.events.join() &&
  left.branch_filter === right.branch_filter &&
  left.ssl_verification === right.ssl_verification;

/** Whether a change sends more out, or sends it less safely. */
function exposes(url: string, before: Facts, after: Facts): boolean {
  return (
    url.startsWith('http:') ||
    !after.ssl_verification ||
    after.events.some((event) => !before.events.includes(event)) ||
    after.branch_filter !== before.branch_filter
  );
}

const tokenOf = (rule: WebhookRule, env: SecretOptions['env']): string | undefined =>
  rule.token_from === undefined ? undefined : env[rule.token_from] || undefined;

/** The attributes GitLab takes for what the policy declares of a webhook. */
function declaredBody(rule: WebhookRule, facts: Facts, all: boolean): Record<string, unknown> {
  const events = Object.entries(WEBHOOK_EVENTS).map(
    ([name, attribute]) => [attribute, facts.events.includes(name)] as const,
  );
  return {
    ...(all || rule.events ? Object.fromEntries(events) : {}),
    ...(all || rule.branch_filter !== undefined
      ? { push_events_branch_filter: facts.branch_filter }
      : {}),
    ...(all || rule.ssl_verification !== undefined
      ? { enable_ssl_verification: facts.ssl_verification }
      : {}),
  };
}

const MISSING_TOKEN =
  'The environment variable that "token_from" names is missing or empty. Set it.';

/**
 * What names each webhook in keys and ids. Webhooks whose URLs look the same
 * once shown are told apart by their id in GitLab, or by their place among the
 * declared ones while they do not exist.
 */
function labels(rules: readonly WebhookRule[]) {
  const alike = new Map<string, string[]>();
  for (const { url } of rules) {
    const found = alike.get(shownUrl(url)) ?? [];
    if (!found.includes(url)) alike.set(shownUrl(url), [...found, url]);
  }
  return (url: string, id?: number): string => {
    const shown = shownUrl(url);
    const urls = alike.get(shown) ?? [];
    const which = id === undefined ? `new ${urls.indexOf(url) + 1}` : `hook ${id}`;
    return `${family}.${shown}${urls.length > 1 ? ` (${which})` : ''}`;
  };
}

/** What reports say of the token GitLab holds. */
const presence = ({ hasToken }: HeldHook) => hasToken ?? 'unknown';

/** What a blocked webhook was asked to be, field by field. */
const askedOf = (rule: WebhookRule) => ({
  url: shownUrl(rule.url),
  ...(rule.events === undefined ? {} : { events: rule.events }),
  ...(rule.branch_filter === undefined ? {} : { branch_filter: rule.branch_filter }),
  ...(rule.ssl_verification === undefined ? {} : { ssl_verification: rule.ssl_verification }),
  ...(rule.token_from === undefined ? {} : { token_from: shownSource(rule.token_from) }),
});

/** Create the adapter. */
export function webhooksAdapter({
  env,
  rotate,
  allowMissing,
}: SecretOptions): ResourceAdapter<HookState, HookWrite> {
  return {
    family,

    read: listHooks,

    plan(target: Target, { hooks, unavailable }, instance) {
      const { version } = instance;
      const planned: Planned<HookWrite>[] = [];
      const blocked: Blocked[] = [];
      const rules = target.policy.webhooks ?? [];
      const labelOf = labels(rules);
      const seen = new Set<string>();
      let notCompared = 0;
      for (const rule of rules) {
        const { url } = rule;
        if (seen.has(url)) continue;
        seen.add(url);
        const found = hooks.filter((hook) => hook.url === url);
        const [current] = found;
        const absent = rule.state === 'absent';
        const stop = (code: Blocked['code'], reason: string) => {
          const to = absent ? null : askedOf(rule);
          blocked.push(blockedOf(target, labelOf(url, current?.id), to, code, reason));
        };
        const unpaid = unavailable || (target.kind === 'group' && isUnlicensed(instance));
        if (unpaid && !absent) {
          stop('unavailable.setting', 'Webhooks of a group need a paid tier of GitLab.');
          continue;
        }
        if (rules.filter((entry) => entry.url === url).length > 1) {
          stop('conflict.duplicate', 'The policy declares this URL more than once. Keep one.');
          continue;
        }
        if (found.length > 1) {
          const ids = found.map((hook) => hook.id).join(', ');
          stop(
            'conflict.duplicate',
            `GitLab holds several webhooks with this URL (ids ${ids}). Remove all but one by hand.`,
          );
          continue;
        }
        const lacking = rule.events?.find((name) => {
          const since = EVENT_SINCE[name]?.[target.kind];
          return since !== undefined && mayBeOlderThan(version, since);
        });
        if (!absent && lacking !== undefined) {
          const since = EVENT_SINCE[lacking]![target.kind];
          stop(
            'unavailable.setting',
            `The "${lacking}" event of a ${target.kind} webhook arrived in ${since}, and GitLab ${version} may not have it.`,
          );
          continue;
        }
        const key = labelOf(url, current?.id);
        if (absent) {
          if (!current) continue;
          const from = {
            url: shownUrl(url),
            ...factsOf(current),
            token_present: presence(current),
          };
          const change = {
            ...changeOf(target, key, 'delete', from, null, 'destructive'),
            subjectId: current.id,
          };
          const data = { rule, id: current.id, writesToken: false };
          planned.push({ change, data, removal: true, identity: current });
          continue;
        }
        const after = wanted(rule, current);
        const writesToken =
          rule.token_from !== undefined && (!current || current.hasToken === false || rotate);
        const unseen = allowMissing && writesToken && env[rule.token_from ?? ''] === undefined;
        if (unseen) notCompared += 1;
        /** A token that GitLab already has, and cannot be read here, is not a difference. */
        const nothing = !writesToken || (unseen && current?.hasToken !== false);
        if (current && nothing && sameFacts(factsOf(current), after)) continue;
        if (writesToken && !unseen && tokenOf(rule, env) === undefined) {
          stop('missing.value', MISSING_TOKEN);
          continue;
        }
        const to = {
          url: shownUrl(url),
          ...after,
          ...(writesToken
            ? {
                token: unseen
                  ? 'not compared'
                  : current && current.hasToken !== false
                    ? 'replaced'
                    : 'set',
                token_from: shownSource(rule.token_from ?? ''),
              }
            : {}),
        };
        if (!current) {
          const change = changeOf(target, key, 'create', null, to, 'sensitive');
          planned.push({ change, data: { rule, writesToken } });
          continue;
        }
        const replaces = writesToken && current.hasToken !== false;
        const risk = replaces
          ? 'destructive'
          : writesToken || exposes(url, factsOf(current), after)
            ? 'sensitive'
            : 'normal';
        const from = { url: shownUrl(url), ...factsOf(current), token_present: presence(current) };
        const note = replaces ? 'GitLab does not keep the token it replaces.' : undefined;
        planned.push({
          change: {
            ...changeOf(target, key, 'update', from, to, risk, note),
            subjectId: current.id,
          },
          data: { rule, id: current.id, writesToken },
          identity: current,
        });
      }
      return { planned, blocked, notCompared };
    },

    async apply({ writer, target }, planned) {
      const failures = new Map<string, WriteFailure>();
      const base = pathOf(target);
      for (const { change, data } of planned) {
        const { rule, id, writesToken } = data;
        const token = writesToken ? tokenOf(rule, env) : undefined;
        if (writesToken && token === undefined) {
          failures.set(change.id, { code: 'missing.value', message: MISSING_TOKEN, blocked: true });
          continue;
        }
        const secret = token === undefined ? {} : { token };
        const failure = await attempt(() => {
          if (change.action === 'delete') return writer.delete(`${base}/${id}`);
          const facts = change.to as Facts;
          if (id !== undefined) {
            return writer.put(`${base}/${id}`, { ...declaredBody(rule, facts, false), ...secret });
          }
          return writer.post(base, {
            url: rule.url,
            ...declaredBody(rule, facts, true),
            ...secret,
          });
        });
        if (!failure) continue;
        const unconfirmable = failure.uncertain === true && writesToken && id !== undefined;
        failures.set(
          change.id,
          unconfirmable
            ? {
                ...failure,
                uncertain: false,
                message: `${failure.message} A token cannot be read back, so apply again with --rotate-secrets.`,
              }
            : failure,
        );
      }
      return failures;
    },

    async verify(reader, target, planned) {
      const { hooks } = await listHooks(reader, target);
      const mismatches = new Map<string, string>();
      for (const { change, data } of planned) {
        const { rule, id, writesToken } = data;
        const held = hooks.find((hook) =>
          id === undefined ? hook.url === rule.url : hook.id === id,
        );
        if (change.action === 'delete') {
          if (held) mismatches.set(change.id, 'GitLab still holds the webhook.');
        } else if (!held) {
          mismatches.set(change.id, `GitLab holds no webhook for ${quote(shownUrl(rule.url))}.`);
        } else if (!sameFacts(factsOf(held), change.to as Facts)) {
          mismatches.set(change.id, `GitLab holds ${JSON.stringify(factsOf(held))}.`);
        } else if (writesToken && held.hasToken === false) {
          mismatches.set(change.id, 'GitLab holds no token.');
        }
      }
      return mismatches;
    },
  };
}
