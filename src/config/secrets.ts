/** Which environment variables a policy reads its secrets from. */

import type { Config, PolicyLayer } from '../types/index.js';

/** The variables that may hold the token of Kitsuform, in order. */
export const TOKEN_VARIABLES = ['KITSUFORM_TOKEN', 'GITLAB_TOKEN'];

const SOURCES = [
  ['variables', 'value_from'],
  ['webhooks', 'token_from'],
] as const;

/**
 * The values the environment holds for every `value_from` and `token_from` of a
 * policy, so that they can be removed from everything written.
 */
export function declaredSecrets(
  config: Config,
  env: Readonly<Record<string, string | undefined>>,
): string[] {
  const layers: PolicyLayer[] = config.groups.flatMap((group) => [
    group.own,
    group.defaults,
    ...[...group.subgroups.values()].map((subgroup) => subgroup.policy),
    ...group.types.values(),
    ...[...group.projects.values()].map((project) => project.policy),
  ]);
  return layers.flatMap((layer) =>
    SOURCES.flatMap(([family, source]) => {
      const rules = (layer[family] ?? []) as readonly Readonly<Record<string, unknown>>[];
      return rules.flatMap((rule) => {
        const value = typeof rule[source] === 'string' ? env[rule[source]] : undefined;
        return value ? [value] : [];
      });
    }),
  );
}
