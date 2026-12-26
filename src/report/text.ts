/** The report for people. Everything from GitLab or the file is escaped. */

import type {
  ApplyResult,
  AuditResult,
  Change,
  Coverage,
  GroupOutcome,
  InstanceReport,
  Outcome,
  PlanResult,
  PolicyReport,
  TargetKind,
  ValidationResult,
} from '../types/index.js';
import { printable, printableLines } from './format.js';

/** A value as the report shows it. */
function shown(value: unknown): string {
  if (value === null || value === undefined) return '(unset)';
  return printable(JSON.stringify(value));
}

function section(title: string, lines: readonly string[]): string[] {
  return lines.length === 0 ? [] : [`  ${title}`, ...lines.map((line) => `    ${line}`)];
}

/** A group or project as a heading. */
function named(path: string, kind: TargetKind = 'project'): string {
  return kind === 'group' ? `${printable(path)} (group)` : printable(path);
}

/** Lines gathered under what they are about. */
function byTarget(entries: readonly { heading: string; line: string }[]): string[] {
  const targets = new Map<string, string[]>();
  for (const { heading, line } of entries) {
    targets.set(heading, [...(targets.get(heading) ?? []), line]);
  }
  return [...targets].flatMap(([heading, lines]) => [
    `  ${heading}`,
    ...lines.map((line) => `    ${line}`),
  ]);
}

function coverage(result: Coverage): string[] {
  return [
    ...section(
      'Not read:',
      result.errors.map((entry) => `${named(entry.path, entry.kind)}: ${printable(entry.message)}`),
    ),
    ...section(
      'Skipped:',
      result.skipped.map((entry) => `${printable(entry.path)}: ${entry.reason}`),
    ),
  ];
}

function totals(result: Coverage, counted: string): string {
  return `  ${counted}, ${result.errors.length} not read, ${result.skipped.length} skipped, ${result.excluded} excluded; ${result.scanned} projects compared.`;
}

function changeLine({ key, from, to, risk, note }: Change): string {
  const mark = risk === 'normal' ? '' : `  [${risk}]`;
  const also = note === undefined ? '' : `  (${printable(note)})`;
  return `${printable(key)}: ${shown(from)} -> ${shown(to)}${mark}${also}`;
}

const bots = ({ ignoredBots }: { ignoredBots: number }): string[] =>
  ignoredBots === 0 ? [] : [`  ${ignoredBots} bot members ignored.`];

function planLines(result: PlanResult): string[] {
  const entries = [
    ...result.changes.map((change) => ({
      heading: named(change.path, change.kind),
      line: changeLine(change),
    })),
    ...result.blocked.map((entry) => ({
      heading: named(entry.path, entry.kind),
      line: `${printable(entry.key)}: ${shown(entry.to)}  [blocked ${entry.code}] ${printable(entry.reason)}`,
    })),
  ];
  return [
    ...byTarget(entries),
    ...coverage(result),
    totals(result, `${result.changes.length} changes, ${result.blocked.length} blocked`),
    ...bots(result),
  ];
}

function outcomeLine({ key, status, code, reason }: Outcome): string {
  const why = code === undefined ? '' : `  [${printable(code)}] ${printable(reason ?? '')}`;
  return `${printable(key)}: ${status}${why}`;
}

function applyLines(result: ApplyResult): string[] {
  const count = (status: Outcome['status']): string =>
    `${result.outcomes.filter((outcome) => outcome.status === status).length} ${status}`;
  return [
    ...byTarget(
      result.outcomes.map((outcome) => ({
        heading: named(outcome.path, outcome.kind),
        line: outcomeLine(outcome),
      })),
    ),
    ...coverage(result),
    totals(result, `${count('applied')}, ${count('failed')}, ${count('blocked')}`),
    ...bots(result),
  ];
}

function auditLines(result: AuditResult): string[] {
  return [
    ...byTarget(
      result.findings.map((finding) => ({
        heading: printable(finding.path),
        line: `${finding.code}: ${printable(finding.message)}`,
      })),
    ),
    ...coverage(result),
    totals(result, `${result.findings.length} findings`),
  ];
}

function resultLines(result: PlanResult | ApplyResult | AuditResult | ValidationResult): string[] {
  if ('changes' in result) return planLines(result);
  if ('outcomes' in result) return applyLines(result);
  if ('findings' in result) return auditLines(result);
  return [`  Valid: ${result.types.length} types, ${result.projects.length} declared projects.`];
}

/** The groups of a report, one block each. Failed groups show their error. */
export function groupLines(groups: readonly GroupOutcome[]): string[] {
  return groups.flatMap((outcome) => [
    printable(outcome.group),
    ...(outcome.result ? resultLines(outcome.result) : []),
    ...(outcome.error ? [`  Error: ${printableLines(outcome.error.message)}`] : []),
  ]);
}

/** The answer of `inspect config`. */
export function policyLines(policy: PolicyReport): string[] {
  const type = policy.type === undefined ? '' : `, type ${printable(policy.type)}`;
  const lines = policy.entries.map(
    ({ key, value, layer, at }) =>
      `  ${printable(key)}: ${shown(value)}  [${printable(layer)}, ${printable(at)}]`,
  );
  return [
    `${named(policy.path, policy.kind)} in the group ${printable(policy.group)}${type}`,
    ...(policy.managed ? [] : ['  Not managed: it is excluded or has "manage: false".']),
    ...(lines.length === 0 ? ['  The policy manages nothing here.'] : lines),
  ];
}

/** The answer of `inspect instance`. */
export function instanceLines(host: string, instance: InstanceReport): string[] {
  const { token, tier } = instance;
  return [
    `Instance: ${printable(host)}`,
    `Version: ${printable(instance.version)}`,
    `Edition: ${instance.edition}${tier ? ` (${printable(tier)})` : ''}`,
    `Token: ${printable(token.name)} (${token.kind})`,
    `Scopes: ${printable(token.scopes.join(', '))}`,
    `Expires: ${token.expiresAt === null ? 'never' : printable(token.expiresAt)}`,
  ];
}
