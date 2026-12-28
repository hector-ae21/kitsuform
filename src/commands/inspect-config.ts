import { readPolicy } from '../config/load.js';
import { isExcluded, resolveGroupPolicy, resolvePolicy } from '../config/resolve.js';
import { secretsOf, shownSource } from '../config/secrets.js';
import { LISTS } from '../config/shape.js';
import { KitsuformError } from '../errors.js';
import { quote } from '../report/format.js';
import { addressOf, shownUrl } from '../resources/webhooks/url.js';
import type {
  CliArguments,
  CommandResult,
  GroupConfig,
  LoadedConfig,
  PolicyEntry,
  PolicyReport,
  ResolvedPolicy,
  ResourceLists,
  Runtime,
} from '../types/index.js';

/** The declared group a full path is in, and the path below it. */
function placeOf(
  config: LoadedConfig,
  path: string,
): { group: GroupConfig; below: string } | undefined {
  const lower = path.toLowerCase();
  const group = config.groups.find(
    (entry) =>
      lower === entry.path.toLowerCase() || lower.startsWith(`${entry.path.toLowerCase()}/`),
  );
  return group && { group, below: path.slice(group.path.length + 1) };
}

/** The layer a path of keys below a group belongs to. */
function layerOf([first, second]: readonly string[]): string {
  if (first === 'defaults') return first;
  const named = first === 'types' || first === 'projects' || first === 'subgroups';
  return named ? `${first}.${second ?? ''}` : 'group';
}

/**
 * A list as written, with the URLs of webhooks shown as reports show them. A
 * URL that is also the value of a `url_from` is not shown at all.
 */
function shownList(
  family: keyof ResourceLists,
  policy: ResolvedPolicy,
  env: Runtime['env'],
): unknown {
  if (family === 'variables') {
    return policy.variables?.map((rule) =>
      rule.value_from === undefined ? rule : { ...rule, value_from: shownSource(rule.value_from) },
    );
  }
  if (family !== 'webhooks') return policy[family];
  const secret = new Set(
    policy.webhooks?.flatMap((rule) => (rule.url_from === undefined ? [] : [addressOf(rule, env)])),
  );
  return policy.webhooks?.map((rule) => ({
    ...rule,
    ...(rule.url === undefined
      ? {}
      : { url: secret.has(rule.url) ? '[redacted]' : shownUrl(rule.url) }),
    ...(rule.url_from === undefined ? {} : { url_from: shownSource(rule.url_from) }),
    ...(rule.token_from === undefined ? {} : { token_from: shownSource(rule.token_from) }),
  }));
}

/** Every managed key of a resolved policy, with where it was written. */
function entriesOf(
  config: LoadedConfig,
  group: GroupConfig,
  policy: ResolvedPolicy,
  env: Runtime['env'],
): PolicyEntry[] {
  const entry = (key: string, value: unknown): PolicyEntry => {
    const origin = policy.origins.get(key) ?? [];
    const at = config.where(['groups', group.path, ...origin]);
    return { key, value, layer: layerOf(origin), at };
  };
  const lists = (Object.keys(LISTS) as (keyof ResourceLists)[]).flatMap((family) =>
    policy[family] === undefined ? [] : [entry(family, shownList(family, policy, env))],
  );
  const access = (['members', 'shared_with'] as const).flatMap((family) => {
    const mode = `${family}_mode`;
    const grants = policy[family]?.entries ?? [];
    return [
      ...(policy.origins.has(mode) ? [entry(mode, policy[family]?.mode ?? 'additive')] : []),
      ...grants.map(({ name, level, expires }) => ({
        ...entry(`${family}.${name.toLowerCase()}`, expires ? { level, expires } : level),
        key: `${family}.${name}`,
      })),
    ];
  });
  const settings = [...policy.settings].map(([key, value]) => entry(key, value));
  return [...settings, ...lists, ...access];
}

function reportOf(config: LoadedConfig, args: CliArguments, runtime: Runtime): PolicyReport {
  const conceal = (policy: ResolvedPolicy): ResolvedPolicy => {
    runtime.secrets?.push(...secretsOf(policy, runtime.env).values);
    return policy;
  };
  const wanted = args.project ?? args.groups[0] ?? '';
  const place = placeOf(config, wanted);
  if (args.project !== undefined) {
    if (!place || place.below === '') {
      throw new KitsuformError(
        `--project ${quote(wanted)} is not inside a group of the policy. Give its full path.`,
        'usage.unknown-project',
      );
    }
    const { group, below } = place;
    const policy = conceal(resolvePolicy(group, below));
    return {
      kind: 'project',
      path: wanted,
      group: group.path,
      ...(policy.type === undefined ? {} : { type: policy.type }),
      managed: policy.manage && !isExcluded(group.exclude, below),
      entries: entriesOf(config, group, policy, runtime.env),
    };
  }
  if (!place) {
    throw new KitsuformError(
      `--group ${quote(wanted)} is not a group of the policy or inside one.`,
      'usage.unknown-group',
    );
  }
  const { group, below } = place;
  const policy = resolveGroupPolicy(group, below);
  return {
    kind: 'group',
    path: wanted,
    group: group.path,
    managed: true,
    entries: policy ? entriesOf(config, group, conceal(policy), runtime.env) : [],
  };
}

/**
 * `inspect config`: what the policy asks of one group or project. The type of a
 * project is written in the policy, so GitLab is never contacted.
 */
export async function runInspectConfig(
  args: CliArguments,
  runtime: Runtime,
): Promise<CommandResult> {
  const config = readPolicy(args.config, (runtime.now ?? Date.now)());
  return {
    host: null,
    exitCode: 0,
    groups: [],
    warnings: [],
    notes: [],
    policy: reportOf(config, args, runtime),
  };
}
