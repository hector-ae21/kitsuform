/**
 * Webhooks of a group or project. A webhook is the one with exactly its URL,
 * which reports show without what may be secret in it. A URL read from the
 * environment is a secret, shown only as the name of its variable.
 */

import { readVariable, shownSource } from '../../config/secrets.js';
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
  Warning,
  WebhookRule,
  WriteFailure,
} from '../../types/index.js';
import { blockedOf, changeOf } from '../change.js';
import type { SecretOptions } from '../variables/adapter.js';
import { attempt } from '../write.js';
import { EVENT_SINCE, WEBHOOK_EVENTS } from './events.js';
import { addressOf, shownUrl } from './url.js';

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
  /** Never part of a report: it may be a secret. */
  readonly address: string;
  readonly id?: number;
  readonly writesToken: boolean;
}

const family = 'webhooks';

const pathOf = ({ kind, resource }: Target): string => `/${kind}s/${resource.id}/hooks`;

const eventsOf = (wanted: readonly string[]): string[] =>
  Object.keys(WEBHOOK_EVENTS).filter((name) => wanted.includes(name));

/** The declared webhooks as GitLab holds them now. */
async function listHooks(
  reader: Reader,
  target: Target,
  env: SecretOptions['env'],
): Promise<HookState> {
  const rules = target.policy.webhooks ?? [];
  const declared = new Set(
    rules.map((rule) => addressOf(rule, env)).filter((address) => address !== undefined),
  );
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

const isUnencrypted = (url: string): boolean => new URL(url).protocol === 'http:';

/** What a report cannot show of an address it hides: that it is sent in clear. */
const clearNote = (url: string, shown: Shown): string | undefined =>
  'url_from' in shown && isUnencrypted(url)
    ? 'The address is sent over http, unencrypted.'
    : undefined;

const notesOf = (...notes: readonly (string | undefined)[]): string | undefined =>
  notes.filter((note) => note !== undefined).join(' ') || undefined;

/** Whether a change sends more out, or sends it less safely. */
function exposes(url: string, before: Facts, after: Facts): boolean {
  return (
    isUnencrypted(url) ||
    !after.ssl_verification ||
    after.events.some((event) => !before.events.includes(event)) ||
    after.branch_filter !== before.branch_filter
  );
}

const tokenOf = (rule: WebhookRule, env: SecretOptions['env']): string | undefined =>
  rule.token_from === undefined ? undefined : readVariable(env, rule.token_from) || undefined;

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

/** A declared rule, with the address it asks for when the environment has it. */
interface Declared {
  readonly rule: WebhookRule;
  readonly address: string | undefined;
}

/** How reports name the address of a webhook. */
type Shown = { readonly url: string } | { readonly url_from: string };

/** What two rules share when they are about one webhook. */
const identityOf = ({ rule, address }: Declared): string => address ?? `$${rule.url_from}`;

/**
 * How each rule is named in reports. An address that any `url_from` holds is
 * named by that variable, also where the policy writes it as a `url`.
 */
function shownRules(entries: readonly Declared[]) {
  const sources = new Map<string, string>();
  for (const { rule, address } of entries) {
    if (address === undefined || rule.url_from === undefined) continue;
    if (!sources.has(address)) sources.set(address, rule.url_from);
  }
  return ({ rule, address }: Declared): Shown => {
    const name = rule.url_from ?? sources.get(address!);
    return name === undefined ? { url: shownUrl(rule.url!) } : { url_from: shownSource(name) };
  };
}

const textOf = (shown: Shown): string => ('url' in shown ? shown.url : shown.url_from);

/**
 * What names each webhook in keys and ids. Webhooks that look the same once
 * shown are told apart by their id in GitLab, or by their place among the
 * declared ones while they do not exist.
 */
function labels(entries: readonly Declared[], shownOf: (entry: Declared) => Shown) {
  const alike = new Map<string, string[]>();
  for (const entry of entries) {
    const text = textOf(shownOf(entry));
    const found = alike.get(text) ?? [];
    if (!found.includes(identityOf(entry))) alike.set(text, [...found, identityOf(entry)]);
  }
  return (entry: Declared, id?: number): string => {
    const text = textOf(shownOf(entry));
    const identities = alike.get(text) ?? [];
    const which =
      id === undefined ? `new ${identities.indexOf(identityOf(entry)) + 1}` : `hook ${id}`;
    return `${family}.${text}${identities.length > 1 ? ` (${which})` : ''}`;
  };
}

/** Why a rule with `url_from` has no address, without saying anything of the value. */
function missingAddress(name: string): string {
  const named =
    shownSource(name) === name
      ? `The environment variable ${quote(name)} that "url_from" names`
      : 'The environment variable that "url_from" names';
  return `${named} is missing, empty or not an address a webhook can have. Set it to an http or https URL without spaces, a user or a password.`;
}

/** What is said of a webhook that is left out of the plan because its address is unknown. */
function notComparedWarning(target: Target, key: string, rule: WebhookRule): Warning {
  const state = rule.state ?? 'present';
  const events = rule.events?.join(', ') ?? 'not declared';
  const ssl = rule.ssl_verification ?? 'not declared';
  return {
    code: 'webhooks.not-compared',
    message: `The webhook ${key} of ${quote(target.resource.fullPath)} was not compared, because the variable that "url_from" names is absent. State: ${state}. Events: ${events}. ssl_verification: ${ssl}.`,
  };
}

/** What a create from `url_from` leaves behind once the value changes. */
function formerAddressNote(name: string): string {
  const named = shownSource(name) === name ? name : 'the variable that "url_from" names';
  return `The address is the only thing that identifies it: when the value of ${named} changes, a new webhook is created and this one is left in GitLab.`;
}

/** What reports say of the token GitLab holds. */
const presence = ({ hasToken }: HeldHook) => hasToken ?? 'unknown';

/** What a blocked webhook was asked to be, field by field. */
const askedOf = (rule: WebhookRule, shown: Shown) => ({
  ...shown,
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

    read(reader, target) {
      return listHooks(reader, target, env);
    },

    plan(target: Target, { hooks, unavailable }, instance) {
      const { version } = instance;
      const planned: Planned<HookWrite>[] = [];
      const blocked: Blocked[] = [];
      const entries = (target.policy.webhooks ?? []).map((rule) => ({
        rule,
        address: addressOf(rule, env),
      }));
      const shownOf = shownRules(entries);
      const labelOf = labels(entries, shownOf);
      const seen = new Set<string>();
      const warnings: Warning[] = [];
      let notCompared = 0;
      /** An absent variable leaves the webhook unknown, so there is nothing to compare. */
      const isUnknown = ({ rule, address }: Declared): boolean =>
        address === undefined && allowMissing && readVariable(env, rule.url_from!) === undefined;
      for (const entry of entries) {
        const { rule, address } = entry;
        const identity = identityOf(entry);
        if (seen.has(identity)) {
          if (isUnknown(entry)) {
            warnings.push(notComparedWarning(target, labelOf(entry), rule));
          }
          continue;
        }
        seen.add(identity);
        const shown = shownOf(entry);
        const found = hooks.filter((hook) => hook.url === address);
        const [current] = found;
        const absent = rule.state === 'absent';
        const stop = (code: Blocked['code'], reason: string) => {
          const to = absent ? null : askedOf(rule, shown);
          blocked.push(blockedOf(target, labelOf(entry, current?.id), to, code, reason));
        };
        const unpaid = unavailable || (target.kind === 'group' && isUnlicensed(instance));
        if (unpaid && !absent) {
          stop('unavailable.setting', 'Webhooks of a group need a paid tier of GitLab.');
          continue;
        }
        if (isUnknown(entry)) {
          warnings.push(notComparedWarning(target, labelOf(entry), rule));
          notCompared += 1;
          continue;
        }
        if (address === undefined) {
          stop('missing.value', missingAddress(rule.url_from!));
          continue;
        }
        if (entries.filter((other) => identityOf(other) === identity).length > 1) {
          stop('conflict.duplicate', 'The policy declares this address more than once. Keep one.');
          continue;
        }
        if (found.length > 1) {
          const ids = found.map((hook) => hook.id).join(', ');
          stop(
            'conflict.duplicate',
            `GitLab holds several webhooks with this address (ids ${ids}). Remove all but one by hand.`,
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
        const key = labelOf(entry, current?.id);
        if (absent) {
          if (!current) continue;
          const from = {
            ...shown,
            ...factsOf(current),
            token_present: presence(current),
          };
          const change = {
            ...changeOf(target, key, 'delete', from, null, 'destructive'),
            subjectId: current.id,
          };
          const data = { rule, address, id: current.id, writesToken: false };
          planned.push({ change, data, removal: true, identity: current });
          continue;
        }
        const after = wanted(rule, current);
        const writesToken =
          rule.token_from !== undefined && (!current || current.hasToken === false || rotate);
        const unseen =
          allowMissing && writesToken && readVariable(env, rule.token_from ?? '') === undefined;
        if (unseen) notCompared += 1;
        /** A token that GitLab already has, and cannot be read here, is not a difference. */
        const nothing = !writesToken || (unseen && current?.hasToken !== false);
        if (current && nothing && sameFacts(factsOf(current), after)) continue;
        if (writesToken && !unseen && tokenOf(rule, env) === undefined) {
          stop('missing.value', MISSING_TOKEN);
          continue;
        }
        const to = {
          ...shown,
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
          const former = rule.url_from === undefined ? undefined : formerAddressNote(rule.url_from);
          const note = notesOf(former, clearNote(address, shown));
          const change = changeOf(target, key, 'create', null, to, 'sensitive', note);
          planned.push({ change, data: { rule, address, writesToken } });
          continue;
        }
        const replaces = writesToken && current.hasToken !== false;
        const risk = replaces
          ? 'destructive'
          : writesToken || exposes(address, factsOf(current), after)
            ? 'sensitive'
            : 'normal';
        const from = { ...shown, ...factsOf(current), token_present: presence(current) };
        const note = notesOf(
          replaces ? 'GitLab does not keep the token it replaces.' : undefined,
          clearNote(address, shown),
        );
        planned.push({
          change: {
            ...changeOf(target, key, 'update', from, to, risk, note),
            subjectId: current.id,
          },
          data: { rule, address, id: current.id, writesToken },
          identity: current,
        });
      }
      return { planned, blocked, notCompared, warnings };
    },

    async apply({ writer, target }, planned) {
      const failures = new Map<string, WriteFailure>();
      const base = pathOf(target);
      for (const { change, data } of planned) {
        const { rule, address, id, writesToken } = data;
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
            url: address,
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
      const { hooks } = await listHooks(reader, target, env);
      const mismatches = new Map<string, string>();
      for (const { change, data } of planned) {
        const { address, id, writesToken } = data;
        const held = hooks.find((hook) =>
          id === undefined ? hook.url === address : hook.id === id,
        );
        if (change.action === 'delete') {
          if (held) mismatches.set(change.id, 'GitLab still holds the webhook.');
        } else if (!held) {
          const wanted = quote(textOf(change.to as Shown));
          mismatches.set(change.id, `GitLab holds no webhook for ${wanted}.`);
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
