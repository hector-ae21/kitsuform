/** What a whole policy takes from the environment. */

import type { LoadedConfig } from '../types/index.js';
import { resolveGroupPolicy, resolvePolicy } from './resolve.js';
import { secretsOf } from './secrets.js';

/**
 * The values to remove from everything written, for every group, subgroup and
 * project of the policy. A run registers them before it asks GitLab anything.
 */
export function policySecrets(
  config: LoadedConfig,
  env: Readonly<Record<string, string | undefined>>,
): string[] {
  const policies = config.groups.flatMap((group) => [
    resolvePolicy(group, ''),
    ...[...group.projects.keys()].map((path) => resolvePolicy(group, path)),
    resolveGroupPolicy(group),
    ...[...group.subgroups.keys()].map((path) => resolveGroupPolicy(group, path)),
  ]);
  const values = policies.flatMap((policy) => (policy ? secretsOf(policy, env).values : []));
  return [...new Set(values)];
}
