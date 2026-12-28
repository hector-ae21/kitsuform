import { readPolicy } from '../config/load.js';
import { policySecrets } from '../config/policy-secrets.js';
import { KitsuformError } from '../errors.js';
import { worstExit } from '../exit.js';
import { checkHostStatements } from '../gitlab/address.js';
import { openSession } from '../plan/session.js';
import { walkGroups } from '../plan/walk.js';
import { quote } from '../report/format.js';
import type {
  AuditResult,
  CliArguments,
  CommandResult,
  Finding,
  GroupConfig,
  ProjectTarget,
  Runtime,
} from '../types/index.js';

/** `audit`: which projects do not meet the rules of their group. */
export async function runAudit(args: CliArguments, runtime: Runtime): Promise<CommandResult> {
  const config = readPolicy(args.config);
  const secrets = runtime.secrets ?? [];
  secrets.push(...policySecrets(config, runtime.env));
  const { host, reader, warnings } = await openSession(
    {
      host: args.host,
      concurrency: args.concurrency,
      env: runtime.env,
      now: runtime.now,
      secrets,
      warnings: runtime.warnings,
    },
    (address) => checkHostStatements(config.hosts, address),
  );
  const groups = await walkGroups<Finding, AuditResult>(
    reader,
    config,
    args,
    async (group) => async (target) => {
      const items = findings(group, target);
      return { items, exitCode: items.length > 0 ? 1 : 0 };
    },
    ({ items, errors, skipped, scanned, excluded }) => ({
      findings: items,
      errors,
      skipped,
      scanned,
      excluded,
    }),
  );
  const unchecked = config.groups
    .filter((group) => Object.keys(group.audit).length === 0)
    .filter((group) => groups.some((outcome) => outcome.group === group.path))
    .map((group) => ({
      code: 'audit.no-rules',
      message: `The group ${quote(group.path)} declares no audit rules.`,
    }));
  return {
    host,
    groups,
    warnings: [...warnings, ...unchecked],
    notes: [],
    exitCode: worstExit(groups.map((group) => group.exitCode)),
  };
}

/**
 * The rules one project does not meet, from what the listing says about it.
 *
 * @throws KitsuformError when an attribute a rule needs was not returned.
 */
function findings(group: GroupConfig, { resource: project, policy }: ProjectTarget): Finding[] {
  const rules = group.audit;
  const found: Finding[] = [];
  const add = (code: Finding['code'], message: string): void => {
    found.push({ path: project.fullPath, code, message });
  };
  const attribute = (name: string): unknown => {
    if (Object.hasOwn(project.attributes, name)) return project.attributes[name];
    throw new KitsuformError(
      `GitLab did not return "${name}". Check the role of the token.`,
      'gitlab.unreadable',
      4,
    );
  };

  if (rules.require_description && !String(attribute('description') ?? '').trim()) {
    add('require_description', 'has no description');
  }
  if (rules.require_topics || rules.max_topics !== undefined) {
    const topics = attribute('topics');
    const count = Array.isArray(topics) ? topics.length : 0;
    if (rules.require_topics && count === 0) add('require_topics', 'has no topics');
    if (rules.max_topics !== undefined && count > rules.max_topics) {
      add('max_topics', `has ${count} topics and at most ${rules.max_topics} are allowed`);
    }
  }
  if (rules.require_type && policy.type === undefined) {
    add('require_type', 'has no type in the policy');
  }
  return found;
}
