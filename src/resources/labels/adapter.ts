/** Labels of a project. Those inherited from a group are left to the group. */

import { record } from '../../gitlab/body.js';
import { readGroup } from '../../gitlab/discover.js';
import { GitLabError } from '../../gitlab/errors.js';
import { printable, quote } from '../../report/format.js';
import type {
  Blocked,
  LabelRule,
  Planned,
  Reader,
  ResourceAdapter,
  Target,
  WriteFailure,
} from '../../types/index.js';
import { blockedOf, changeOf } from '../change.js';
import { attempt } from '../write.js';
import { normalizeColor } from './colors.js';

/** A label as GitLab holds it. */
export interface Label {
  readonly id: number;
  readonly name: string;
  readonly color: string;
  readonly description: string;
  /** Whether it belongs to the project, not to a group above it. */
  readonly own: boolean;
}

/** The labels of a project, and the groups that own the inherited ones in question. */
export interface LabelState {
  readonly labels: readonly Label[];
  readonly owners: ReadonlyMap<string, string>;
}

/** What a change of a label needs. */
export interface LabelWrite {
  readonly id?: number;
  /** Absent when the label is removed. */
  readonly after?: { readonly name: string; readonly color: string; readonly description?: string };
}

const family = 'labels';

/** The labels of a project, inherited ones included. */
export async function listLabels(reader: Reader, id: number): Promise<Label[]> {
  const path = `/projects/${id}/labels`;
  return (await reader.getAll(path)).map((item) => {
    const body = record(item, path);
    return {
      id: Number(body['id']),
      name: String(body['name']),
      color: String(body['color']),
      description: String(body['description'] ?? ''),
      own: body['is_project_label'] !== false,
    };
  });
}

const colorOf = (color: string): string => normalizeColor(color) ?? color;

const formOf = ({ name, color, description }: Label) => ({
  name,
  color: colorOf(color),
  description,
});

/** Whether a label already is what was asked. A description not asked for is not looked at. */
function matches(label: Label, after: NonNullable<LabelWrite['after']>): boolean {
  return (
    label.name === after.name &&
    colorOf(label.color) === after.color &&
    (after.description === undefined || label.description === after.description)
  );
}

/** Create the adapter. It remembers the labels of each group it reads. */
export function labelsAdapter(): ResourceAdapter<LabelState, LabelWrite> {
  const groups = new Map<string, Promise<ReadonlySet<string>>>();
  const labelsOf = (reader: Reader, path: string): Promise<ReadonlySet<string>> => {
    let found = groups.get(path);
    if (!found) {
      found = readGroup(reader, path)
        .then(({ id }) =>
          reader.getAll(`/groups/${id}/labels`, {
            only_group_labels: true,
            include_ancestor_groups: false,
          }),
        )
        .then((items) => new Set(items.map((item) => String(record(item, path)['name']))))
        .catch((error: unknown) => {
          if (error instanceof GitLabError) return new Set<string>();
          throw error;
        });
      groups.set(path, found);
    }
    return found;
  };

  /** The closest group above a project that has a label of this name. */
  const ownerOf = async (reader: Reader, project: string, name: string) => {
    const parts = project.split('/').slice(0, -1);
    for (let length = parts.length; length > 0; length -= 1) {
      const path = parts.slice(0, length).join('/');
      if ((await labelsOf(reader, path)).has(name)) return path;
    }
    return undefined;
  };

  return {
    family,

    async read(reader, { resource: project, policy }) {
      const owners = new Map<string, string>();
      if (!policy.labels?.length) return { labels: [], owners };
      const labels = await listLabels(reader, project.id);
      const asked = new Set(policy.labels.flatMap((rule) => [rule.name, rule.renamed_from]));
      for (const label of labels.filter((entry) => !entry.own && asked.has(entry.name))) {
        const owner = await ownerOf(reader, project.fullPath, label.name);
        if (owner) owners.set(label.name, owner);
      }
      return { labels, owners };
    },

    plan(target: Target, { labels, owners }) {
      const planned: Planned<LabelWrite>[] = [];
      const blocked: Blocked[] = [];
      const inherited = (rule: LabelRule, name: string) => {
        const owner = owners.get(name);
        const where = owner ? `the group ${quote(owner)}` : 'a group above';
        const reason = `The label ${quote(name)} comes from ${where}. Change it there, or use another name.`;
        const to = rule.state === 'absent' ? null : rule;
        blocked.push(blockedOf(target, `${family}.${rule.name}`, to, 'conflict.inherited', reason));
      };

      for (const rule of target.policy.labels ?? []) {
        const key = `${family}.${rule.name}`;
        const current = labels.find((label) => label.name === rule.name);
        if (rule.state === 'absent') {
          if (current && !current.own) inherited(rule, current.name);
          else if (current) {
            const change = changeOf(target, key, 'delete', formOf(current), null, 'destructive');
            const subject = { ...change, subjectId: current.id };
            planned.push({ change: subject, data: { id: current.id }, identity: current.id });
          }
          continue;
        }
        const former = labels.find((label) => label.name === rule.renamed_from);
        const existing = current ?? former;
        if (existing && !existing.own) {
          inherited(rule, existing.name);
          continue;
        }
        const after = {
          name: rule.name,
          color: colorOf(rule.color ?? ''),
          ...(rule.description === undefined ? {} : { description: rule.description }),
        };
        if (!existing) {
          const to = { description: '', ...after };
          planned.push({ change: changeOf(target, key, 'create', null, to), data: { after } });
          continue;
        }
        if (matches(existing, after)) continue;
        const to = { description: existing.description, ...after };
        const change = changeOf(target, key, 'update', formOf(existing), to);
        planned.push({
          change: { ...change, subjectId: existing.id },
          data: { id: existing.id, after },
          identity: existing.id,
        });
      }
      return { planned, blocked };
    },

    async apply({ writer, target }, planned) {
      const failures = new Map<string, WriteFailure>();
      const base = `/projects/${target.resource.id}/labels`;
      for (const { change, data } of planned) {
        const { id, after } = data;
        const failure = await attempt(() => {
          if (!after) return writer.delete(`${base}/${id}`);
          if (id === undefined) return writer.post(base, after);
          const { name, ...rest } = after;
          const renamed = (change.from as { name: string }).name !== name;
          return writer.put(`${base}/${id}`, { ...rest, ...(renamed ? { new_name: name } : {}) });
        });
        if (failure) failures.set(change.id, failure);
      }
      return failures;
    },

    async verify(reader, { resource: project }, planned) {
      const labels = await listLabels(reader, project.id);
      const mismatches = new Map<string, string>();
      for (const { change, data } of planned) {
        const { id, after } = data;
        const held = labels.find((label) =>
          id === undefined ? label.own && label.name === after?.name : label.id === id,
        );
        if (after ? held && matches(held, after) : !held) continue;
        const form = held ? printable(JSON.stringify(formOf(held))) : 'no such label';
        mismatches.set(change.id, `GitLab holds ${form}.`);
      }
      return mismatches;
    },
  };
}
