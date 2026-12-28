/**
 * CI/CD variables of a group or project. No value leaves this module: what
 * GitLab holds is compared as it is read and dropped.
 */

import { createHash, timingSafeEqual } from 'node:crypto';
import { readVariable, shownSource } from '../../config/secrets.js';
import { record } from '../../gitlab/body.js';
import { mayBeOlderThan } from '../../gitlab/instance.js';
import { MINIMUM_GITLAB_VERSION } from '../../gitlab/minimum-version.js';
import { quote } from '../../report/format.js';
import type {
  Blocked,
  Planned,
  Reader,
  ResourceAdapter,
  Risk,
  Target,
  VariableRule,
  WriteFailure,
} from '../../types/index.js';
import { blockedOf, changeOf } from '../change.js';
import { isUnlicensed, unlessUnoffered } from '../premium.js';
import { attempt } from '../write.js';
import { createWithProvenScope } from './scoped-create.js';

/** The attributes of a variable, in the words of the policy file. */
interface Attributes {
  readonly masked: boolean;
  readonly hidden: boolean;
  readonly protected: boolean;
  readonly raw: boolean;
  readonly type: string;
  readonly description: string;
}

/** What a declared variable is in GitLab, without its value. */
export interface HeldVariable extends Attributes {
  readonly key: string;
  readonly environment: string;
  /** How the value compares with the one in the environment. */
  readonly value: 'same' | 'differs' | 'unknown' | 'unmanaged';
  /** Why the value GitLab holds cannot be masked, when it is read with and without `raw`. */
  readonly flaws: { readonly raw?: string; readonly expanded?: string };
}

/** The declared variables of a group or project, and where each declared key exists. */
export interface VariableState {
  readonly held: readonly HeldVariable[];
  readonly scopes: ReadonlyMap<string, readonly string[]>;
  /** Whether GitLab does not offer this group what its paid tiers have. */
  readonly unpaid: boolean;
}

/** What a change of a variable needs. The value is read again when it is written. */
export interface VariableWrite {
  readonly rule: VariableRule;
  readonly writesValue: boolean;
  /** Whether GitLab has to show the scope of the new variable before it gets the value. */
  readonly provesScope?: boolean;
}

/**
 * Where the values come from, whether to write what cannot be compared, and the
 * plan of the instance, which spares a group being asked about its tier.
 */
export interface SecretOptions {
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly rotate: boolean;
  /** Whether a value whose environment variable is absent is left uncompared. */
  readonly allowMissing: boolean;
  readonly tier?: string | undefined;
}

const family = 'variables';
const SHORTEST_MASKED = 8;

const environmentOf = (rule: VariableRule): string => rule.environment ?? '*';

const pathOf = ({ kind, resource }: Target): string => `/${kind}s/${resource.id}/variables`;

const keyOf = (rule: VariableRule): string => {
  const environment = environmentOf(rule);
  return `${family}.${rule.key}${environment === '*' ? '' : `@${environment}`}`;
};

/**
 * The value the policy asks for: `undefined` when it is not managed, and `null`
 * when the environment does not have it.
 */
function valueOf(rule: VariableRule, env: SecretOptions['env']): string | null | undefined {
  if (rule.value_from === undefined) return undefined;
  const found = readVariable(env, rule.value_from) ?? '';
  if (found !== '') return found;
  return rule.allow_empty ? '' : null;
}

/** Why GitLab would refuse to mask a value, without saying anything of it. */
function maskFlaw(value: string, raw: boolean): string | undefined {
  if (/\s/.test(value)) return 'it has spaces or several lines';
  if (value.length < SHORTEST_MASKED) return `it is shorter than ${SHORTEST_MASKED} characters`;
  return !raw && value.includes('$') ? 'it has "$" and "raw" is not true' : undefined;
}

const digest = (text: string): Buffer => createHash('sha256').update(text).digest();

/**
 * Whether GitLab refuses a group the webhooks of the paid tiers, asked when a
 * variable with an environment scope is to be created in it and the instance
 * names no plan. An answer proves nothing: unlicensed instances answer too.
 */
async function unpaidGroup(
  reader: Reader,
  { kind, resource }: Target,
  rules: readonly VariableRule[],
  held: readonly HeldVariable[],
): Promise<boolean> {
  const creates = rules.some(
    (rule) =>
      rule.state !== 'absent' &&
      environmentOf(rule) !== '*' &&
      !held.some((entry) => entry.key === rule.key && entry.environment === environmentOf(rule)),
  );
  if (kind !== 'group' || !creates) return false;
  const hooks = await unlessUnoffered(() => reader.getAll(`/groups/${resource.id}/hooks`));
  return hooks === undefined;
}

/** The declared variables as GitLab holds them now. */
async function listVariables(
  reader: Reader,
  target: Target,
  { env, tier }: Pick<SecretOptions, 'env' | 'tier'>,
): Promise<VariableState> {
  const rules = target.policy.variables ?? [];
  const held: HeldVariable[] = [];
  const scopes = new Map<string, string[]>();
  if (rules.length === 0) return { held, scopes, unpaid: false };
  const path = pathOf(target);
  for (const item of await reader.getAll(path)) {
    const body = record(item, path);
    const key = String(body['key']);
    const declared = rules.filter((rule) => rule.key === key);
    if (declared.length === 0) continue;
    const environment = String(body['environment_scope'] ?? '*');
    scopes.set(key, [...(scopes.get(key) ?? []), environment]);
    const rule = declared.find((entry) => environmentOf(entry) === environment);
    if (!rule) continue;
    const value = typeof body['value'] === 'string' ? body['value'] : undefined;
    const wanted = valueOf(rule, env);
    const compared = (): HeldVariable['value'] => {
      if (typeof wanted !== 'string') return 'unmanaged';
      if (value === undefined) return 'unknown';
      return timingSafeEqual(digest(value), digest(wanted)) ? 'same' : 'differs';
    };
    const raw = value === undefined ? undefined : maskFlaw(value, true);
    const expanded = value === undefined ? undefined : maskFlaw(value, false);
    held.push({
      key,
      environment,
      masked: body['masked'] === true,
      hidden: body['hidden'] === true,
      protected: body['protected'] === true,
      raw: body['raw'] === true,
      type: String(body['variable_type'] ?? 'env_var'),
      description: String(body['description'] ?? ''),
      value: compared(),
      flaws: { ...(raw ? { raw } : {}), ...(expanded ? { expanded } : {}) },
    });
  }
  const unpaid = tier === undefined && (await unpaidGroup(reader, target, rules, held));
  return { held, scopes, unpaid };
}

const ATTRIBUTES = ['masked', 'hidden', 'protected', 'raw', 'type', 'description'] as const;

const formOf = (environment: string, attributes: Attributes) => ({
  environment,
  ...(Object.fromEntries(
    ATTRIBUTES.map((name) => [name, attributes[name]]),
  ) as unknown as Attributes),
});

/** What the policy asks a variable to become; a key it does not declare is kept. */
function wanted(rule: VariableRule, current: Attributes | undefined): Attributes {
  const hidden = current?.hidden ?? rule.hidden ?? false;
  return {
    hidden,
    masked: rule.masked ?? current?.masked ?? hidden,
    protected: rule.protected ?? current?.protected ?? false,
    raw: rule.raw ?? current?.raw ?? false,
    type: rule.type ?? current?.type ?? 'env_var',
    description: rule.description ?? current?.description ?? '',
  };
}

/** Whether an environment scope covers another one. */
function covers(scope: string, other: string): boolean {
  if (scope === other) return false;
  const source = scope
    .split('*')
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp(`^${source}$`).test(other);
}

/** The body GitLab takes for the attributes the policy declares. */
function declaredBody(rule: VariableRule): Record<string, unknown> {
  return {
    ...(rule.masked === undefined ? {} : { masked: rule.masked }),
    ...(rule.protected === undefined ? {} : { protected: rule.protected }),
    ...(rule.raw === undefined ? {} : { raw: rule.raw }),
    ...(rule.type === undefined ? {} : { variable_type: rule.type }),
    ...(rule.description === undefined ? {} : { description: rule.description }),
  };
}

/** Why a variable has no value to write, naming where it was looked for. */
function missingValue(rule: VariableRule): string {
  const name = rule.value_from;
  if (name === undefined) return 'A new variable needs "value_from".';
  const named =
    shownSource(name) === name
      ? `The environment variable ${quote(name)}`
      : 'The environment variable that "value_from" names';
  return `${named} is missing or empty. Set it, or declare "allow_empty: true".`;
}

/** Create the adapter. */
export function variablesAdapter({
  env,
  rotate,
  allowMissing,
  tier,
}: SecretOptions): ResourceAdapter<VariableState, VariableWrite> {
  return {
    family,

    read(reader, target) {
      return listVariables(reader, target, { env, tier });
    },

    plan(target: Target, { held, scopes, unpaid }, instance) {
      const { edition, version } = instance;
      const planned: Planned<VariableWrite>[] = [];
      const blocked: Blocked[] = [];
      let notCompared = 0;
      for (const rule of target.policy.variables ?? []) {
        const key = keyOf(rule);
        const environment = environmentOf(rule);
        const current = held.find(
          (entry) => entry.key === rule.key && entry.environment === environment,
        );
        if (rule.state === 'absent') {
          if (!current) continue;
          const from = formOf(environment, current);
          const change = changeOf(target, key, 'delete', from, null, 'destructive');
          const data = { rule, writesValue: false };
          planned.push({ change, data, removal: true, identity: from });
          continue;
        }
        const stop = (code: Blocked['code'], reason: string) =>
          blocked.push(blockedOf(target, key, formOf(environment, after), code, reason));
        const after = wanted(rule, current);
        const unseen =
          allowMissing &&
          rule.value_from !== undefined &&
          readVariable(env, rule.value_from) === undefined;
        if (unseen) notCompared += 1;
        const value = unseen ? undefined : valueOf(rule, env);
        if (value === null || (!current && value === undefined && !unseen)) {
          stop('missing.value', missingValue(rule));
          continue;
        }
        if (
          current &&
          ((rule.hidden !== undefined && rule.hidden !== current.hidden) ||
            (current.hidden && rule.masked === false))
        ) {
          stop(
            'conflict.hidden',
            'GitLab decides when a variable is created whether it is hidden. Remove it in one run and declare it again in another, or change the policy.',
          );
          continue;
        }
        const dropped =
          target.kind === 'group' && (isUnlicensed(instance) || (unpaid && edition !== 'CE'));
        if (!current && environment !== '*' && dropped) {
          const exposed = scopes.get(rule.key)?.includes('*')
            ? ` The group already holds ${quote(rule.key)} with scope "*", so its value is visible to every environment: if it was meant for one, remove it or rotate it.`
            : '';
          stop(
            'unavailable.setting',
            `Without GitLab Premium, GitLab drops the environment scope of a group variable and gives it to every environment. With it, the role of the token may be too low (use Owner).${exposed}`,
          );
          continue;
        }
        if (!current && after.hidden && mayBeOlderThan(version, MINIMUM_GITLAB_VERSION)) {
          stop(
            'unavailable.setting',
            `A hidden variable is not created on GitLab older than ${MINIMUM_GITLAB_VERSION}, or of a version that cannot be read: it could be stored unmasked.`,
          );
          continue;
        }
        const writesValue =
          value !== undefined &&
          (!current || current.value === 'differs' || (current.value === 'unknown' && rotate));
        const changed = !current || ATTRIBUTES.some((name) => after[name] !== current[name]);
        if (!writesValue && !changed) continue;
        const heldFlaw = current?.flaws[after.raw ? 'raw' : 'expanded'];
        const flaw =
          !unseen &&
          after.masked &&
          (writesValue && typeof value === 'string' ? maskFlaw(value, after.raw) : heldFlaw);
        if (flaw) {
          stop('conflict.masked', `GitLab cannot mask this value: ${flaw}.`);
          continue;
        }
        const provesScope =
          !current && target.kind === 'group' && environment !== '*' && edition !== 'CE';
        const data = { rule, writesValue, ...(provesScope ? { provesScope } : {}) };
        /** What the value is, and where it would be read from. */
        const source = (state: string) => ({
          value: state,
          value_from: shownSource(rule.value_from ?? ''),
        });
        if (!current) {
          const widens = (scopes.get(rule.key) ?? []).some((scope) => covers(environment, scope));
          const to = { ...formOf(environment, after), ...source(unseen ? 'not compared' : 'set') };
          const risk: Risk = widens ? 'sensitive' : 'normal';
          planned.push({ change: changeOf(target, key, 'create', null, to, risk), data });
          continue;
        }
        const exposes =
          (current.masked && !after.masked) || (current.protected && !after.protected);
        const risk: Risk = writesValue ? 'destructive' : exposes ? 'sensitive' : 'normal';
        const from = formOf(environment, current);
        const to = {
          ...formOf(environment, after),
          ...(writesValue ? source(current.value) : {}),
          ...(unseen ? source('not compared') : {}),
        };
        const note = writesValue ? 'GitLab does not keep the value it replaces.' : undefined;
        planned.push({
          change: changeOf(target, key, 'update', from, to, risk, note),
          data,
          identity: [from, current.value],
        });
      }
      return { planned, blocked, notCompared };
    },

    async apply({ reader, writer, target }, planned) {
      const failures = new Map<string, WriteFailure>();
      const base = pathOf(target);
      for (const { change, data } of planned) {
        const { rule, writesValue, provesScope } = data;
        const environment = environmentOf(rule);
        const filter = { environment_scope: environment };
        const value = writesValue ? (valueOf(rule, env) ?? undefined) : undefined;
        if (writesValue && value === undefined) {
          failures.set(change.id, {
            code: 'missing.value',
            message: missingValue(rule),
            blocked: true,
          });
          continue;
        }
        const created = {
          ...declaredBody(rule),
          ...(rule.hidden ? { masked_and_hidden: true } : {}),
        };
        if (provesScope && value !== undefined) {
          const creation = { base, key: rule.key, environment, body: created, value };
          const failed = await createWithProvenScope({ reader, writer }, creation);
          if (failed) failures.set(change.id, failed);
          continue;
        }
        const failure = await attempt(() => {
          const path = `${base}/${encodeURIComponent(rule.key)}`;
          if (change.action === 'delete') {
            return writer.delete(path, { 'filter[environment_scope]': environment });
          }
          if (change.action === 'update') {
            const body = { ...declaredBody(rule), ...(writesValue ? { value } : {}), filter };
            return writer.put(path, body);
          }
          return writer.post(base, {
            ...created,
            key: rule.key,
            value,
            environment_scope: environment,
          });
        });
        if (!failure) continue;
        const unconfirmable =
          failure.uncertain === true &&
          writesValue &&
          (change.to as Attributes).hidden &&
          change.action === 'update';
        failures.set(
          change.id,
          unconfirmable
            ? {
                ...failure,
                uncertain: false,
                message: `${failure.message} A hidden value cannot be read back, so apply again with --rotate-secrets.`,
              }
            : failure,
        );
      }
      return failures;
    },

    async verify(reader, target, planned) {
      const { held } = await listVariables(reader, target, { env, tier });
      const mismatches = new Map<string, string>();
      for (const { change, data } of planned) {
        const { rule, writesValue } = data;
        const found = held.find(
          (entry) => entry.key === rule.key && entry.environment === environmentOf(rule),
        );
        if (change.action === 'delete') {
          if (found) mismatches.set(change.id, 'GitLab still holds the variable.');
          continue;
        }
        if (!found) {
          mismatches.set(change.id, 'GitLab holds no such variable.');
          continue;
        }
        const asked = change.to as Attributes;
        if (ATTRIBUTES.some((name) => found[name] !== asked[name])) {
          const form = JSON.stringify(formOf(found.environment, found));
          mismatches.set(change.id, `GitLab holds ${form}.`);
        } else if (writesValue && found.value === 'differs') {
          mismatches.set(change.id, 'GitLab holds another value.');
        }
      }
      return mismatches;
    },
  };
}
