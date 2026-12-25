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

/** Lines gathered under the project they are about. */
function byProject(entries: readonly { project: string; line: string }[]): string[] {
  const projects = new Map<string, string[]>();
  for (const { project, line } of entries) {
    projects.set(project, [...(projects.get(project) ?? []), line]);
  }
  return [...projects].flatMap(([project, lines]) => [
    `  ${printable(project)}`,
    ...lines.map((line) => `    ${line}`),
  ]);
}

function coverage(result: Coverage): string[] {
  return [
    ...section(
      'Not read:',
      result.errors.map((entry) => `${printable(entry.project)}: ${printable(entry.message)}`),
    ),
    ...section(
      'Skipped:',
      result.skipped.map((entry) => `${printable(entry.project)}: ${entry.reason}`),
    ),
  ];
}

function totals(result: Coverage, counted: string): string {
  return `  ${counted}, ${result.errors.length} not read, ${result.skipped.length} skipped, ${result.excluded} excluded; ${result.scanned} projects compared.`;
}

function changeLine({ key, from, to, risk }: Change): string {
  const mark = risk === 'normal' ? '' : `  [${risk}]`;
  return `${printable(key)}: ${shown(from)} -> ${shown(to)}${mark}`;
}

function planLines(result: PlanResult): string[] {
  const entries = [
    ...result.changes.map((change) => ({ project: change.project, line: changeLine(change) })),
    ...result.blocked.map((entry) => ({
      project: entry.project,
      line: `${printable(entry.key)}: ${shown(entry.to)}  [blocked ${entry.code}] ${printable(entry.reason)}`,
    })),
  ];
  return [
    ...byProject(entries),
    ...coverage(result),
    totals(result, `${result.changes.length} changes, ${result.blocked.length} blocked`),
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
    ...byProject(
      result.outcomes.map((outcome) => ({
        project: outcome.project,
        line: outcomeLine(outcome),
      })),
    ),
    ...coverage(result),
    totals(result, `${count('applied')}, ${count('failed')}, ${count('blocked')}`),
  ];
}

function auditLines(result: AuditResult): string[] {
  return [
    ...byProject(
      result.findings.map((finding) => ({
        project: finding.project,
        line: `${finding.rule}: ${printable(finding.message)}`,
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
