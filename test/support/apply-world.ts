/** A group with one project, and the ways tests apply a policy to it. */

import assert from 'node:assert/strict';
import type { ApplyResult, Outcome, PlanResult } from '../../src/types/index.js';
import type { FakeGitLab, Received } from './fake-gitlab.js';
import { fakeGitLab, policy, runJson } from './harness.js';
import type { Settings } from './harness.js';

/** A policy for the group `g` with these lines under `defaults`. */
export function defaults(lines: string): string {
  return policy(`version: 1\ngroups:\n  g:\n    defaults:\n${lines.replace(/^/gm, '      ')}\n`);
}

export async function world(attributes: Record<string, unknown> = {}) {
  const fake = await fakeGitLab();
  fake.group('g');
  fake.tokenFacts['scopes'] = ['api'];
  const project = fake.project('g/p', { visibility: 'private', ...attributes });
  return { fake, project, state: fake.of(project) };
}

export const isWrite = ({ method, operation }: Received): boolean =>
  operation === undefined ? method !== 'GET' : operation === 'mutation';

export const writes = (fake: FakeGitLab): Received[] => fake.requests.filter(isWrite);

export async function apply(
  fake: FakeGitLab,
  file: string,
  options: string[] = ['--yes'],
  settings?: Settings,
) {
  const run = await runJson(['apply', '--config', file, ...options], fake, settings);
  const result = run.document.groups[0]?.result as ApplyResult | undefined;
  return { ...run, outcomes: result?.outcomes ?? [] };
}

export async function plan(fake: FakeGitLab, file: string) {
  const run = await runJson(['plan', '--config', file], fake);
  return { ...run, result: run.document.groups[0]?.result as PlanResult };
}

/** How each change ended, as `key status code`. */
export const endings = (outcomes: readonly Outcome[]): string[] =>
  outcomes.map(({ key, status, code }) => [key, status, code].filter(Boolean).join(' ')).sort();

/** Apply, expect success, and expect nothing left to do. */
export async function converges(fake: FakeGitLab, file: string, options?: string[]) {
  const applied = await apply(fake, file, options);
  assert.equal(applied.code, 0, applied.stdout);
  const after = await plan(fake, file);
  assert.equal(after.code, 0, after.stdout);
  return applied;
}
