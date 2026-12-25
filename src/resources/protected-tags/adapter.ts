/**
 * Protected tags. GitLab cannot edit a rule, so a change goes through a
 * temporary rule that lets no one create, so that no step opens more than the
 * old rule or the new one. A rule that lets no one create, is named in the form
 * of a temporary rule of a declared name and is not declared itself is taken
 * for one that a stopped run left.
 */

import { record } from '../../gitlab/body.js';
import { printable, quote } from '../../report/format.js';
import type {
  Blocked,
  Level,
  Planned,
  Reader,
  ResourceAdapter,
  Risk,
  Target,
  WriteFailure,
  Writer,
} from '../../types/index.js';
import { blockedOf, changeOf } from '../change.js';
import { LEVELS, levelName, sideOf, width } from '../levels.js';
import type { Side } from '../levels.js';
import { confirm } from '../write.js';

/** A protected tag as GitLab holds it. */
export interface TagRecord {
  readonly name: string;
  readonly create: Side;
}

/** A declared rule that a leftover belongs to, with its level unless it must go. */
interface Claim {
  readonly name: string;
  readonly level?: number | undefined;
}

/** The tag rules of a project. */
export interface TagState {
  readonly rules: readonly TagRecord[];
}

/** What a change of a tag rule needs. */
export interface TagWrite {
  readonly name: string;
  /** Absent when the rule is removed. */
  readonly level?: number;
  /**
   * For a leftover temporary rule: the rules that must be as asked before it
   * goes, without a level when they must be gone.
   */
  readonly after?: readonly Claim[];
}

const family = 'protected_tags';

/** The protected tags of a project. */
export async function listRules(reader: Reader, id: number): Promise<TagRecord[]> {
  const path = `/projects/${id}/protected_tags`;
  return (await reader.getAll(path)).map((item) => {
    const body = record(item, path);
    return { name: String(body['name']), create: sideOf(body['create_access_levels']) };
  });
}

/** The single role level of a rule, if that is all it holds. */
export function singleLevel({ create }: TagRecord): number | undefined {
  const plain = !create.other && create.keys.length === 0 && create.roles.length === 1;
  return plain ? create.roles[0] : undefined;
}

/**
 * The name of the temporary rule: always with two or more stars in a row, the
 * last run of the name lengthened, or two at the end of a name without any.
 */
export function bridgeName(name: string): string {
  return name.includes('*') ? name.replace(/\*(?=[^*]*$)/, '**') : `${name}**`;
}

/** Whether a name is that of a temporary rule of another, however long its run. */
function isBridgeOf(candidate: string, name: string): boolean {
  const [, head = name, run = '', tail = ''] = /^(.*?)(\*+)([^*]*)$/.exec(name) ?? [];
  if (!candidate.startsWith(head) || !candidate.endsWith(tail)) return false;
  const stars = candidate.slice(head.length, candidate.length - tail.length);
  return /^\*{2,}$/.test(stars) && stars.length > run.length;
}

/** The temporary rules of a name that a stopped run may have left. */
function leftovers(
  rules: readonly TagRecord[],
  name: string,
  declared: readonly string[],
): TagRecord[] {
  return rules.filter(
    (rule) =>
      isBridgeOf(rule.name, name) && singleLevel(rule) === 0 && !declared.includes(rule.name),
  );
}

/**
 * The risk of a new rule. Several rules can match one tag, so beside a wildcard
 * a rule that lets more create than another may widen access.
 */
function creationRisk(name: string, level: number, rules: readonly TagRecord[]): Risk {
  const widens = rules.some(
    (rule) =>
      (rule.name.includes('*') || name.includes('*')) && width([level]) > width(rule.create.roles),
  );
  return widens ? 'sensitive' : 'normal';
}

const formOf = (rule: TagRecord) => ({ create: levelName(rule.create.roles) });

interface Steps {
  readonly writer: Writer;
  readonly base: string;
  readonly list: () => Promise<TagRecord[]>;
}

/** Writes of one rule, each confirmed by reading. */
function steps({ writer, base, list }: Steps) {
  const holds = async (name: string, level: number) =>
    (await list()).some((rule) => rule.name === name && singleLevel(rule) === level);
  return {
    holds,
    add: (name: string, level: number) =>
      confirm(
        () => writer.post(base, { name, create_access_level: level }),
        () => holds(name, level),
      ),
    remove: (name: string) =>
      confirm(
        () => writer.delete(`${base}/${encodeURIComponent(name)}`),
        async () => (await list()).every((rule) => rule.name !== name),
      ),
  };
}

/**
 * Replace a rule without a gap. A temporary rule that a stopped run left is
 * used again and not removed here: its removal is a change of the plan. One
 * created here is only removed when the rule it stands for is known to exist.
 */
async function bridge(
  io: Steps,
  name: string,
  level: number,
  declared: readonly string[],
): Promise<WriteFailure | undefined> {
  const { add, remove, holds } = steps(io);
  const current = await io.list();
  const previous = current.find((rule) => rule.name === name);
  const [left] = leftovers(current, name, declared);
  let temporary = left?.name ?? bridgeName(name);
  if (!left) {
    const taken = new Set([...current.map((rule) => rule.name), ...declared]);
    while (taken.has(temporary)) temporary = bridgeName(temporary);
    const opened = await add(temporary, 0);
    if (opened) return opened;
  }
  const still = `The temporary rule ${quote(temporary)} is still there.`;

  const removed = await remove(name);
  if (removed) {
    const kept = previous && singleLevel(previous);
    const intact = kept !== undefined && (await holds(name, kept).catch(() => false));
    const refused = removed.uncertain === false;
    if (intact && refused && !left && !(await remove(temporary))) return removed;
    return { code: removed.code, message: `${removed.message} ${still}` };
  }

  const created = await add(name, level);
  if (created) {
    const message = `${created.message} Tags matching ${quote(name)} are locked by the temporary rule ${quote(temporary)}. Run "plan" and "apply" again.`;
    return { code: created.code, message };
  }

  if (left) return undefined;
  const closed = await remove(temporary);
  return closed ? { code: 'bridge.leftover', message: `${closed.message} ${still}` } : undefined;
}

/** Create the adapter. */
export function protectedTagsAdapter(): ResourceAdapter<TagState, TagWrite> {
  return {
    family,

    async read(reader, { resource: project, policy }) {
      if (!policy.protected_tags?.length) return { rules: [] };
      return { rules: await listRules(reader, project.id) };
    },

    plan(target: Target, { rules }) {
      const declared = target.policy.protected_tags ?? [];
      const planned: Planned<TagWrite>[] = [];
      const blocked: Blocked[] = [];
      const add = (
        name: string,
        data: TagWrite,
        ...change: Parameters<typeof changeOf> extends [unknown, unknown, ...infer Rest]
          ? Rest
          : never
      ) => planned.push({ change: changeOf(target, `${family}.${name}`, ...change), data });
      const remove = (rule: TagRecord, data: TagWrite) => {
        const change = changeOf(
          target,
          `${family}.${rule.name}`,
          'delete',
          formOf(rule),
          null,
          'sensitive',
        );
        planned.push({ change, data, removal: true, identity: rule.create });
      };

      const names = declared.map((rule) => rule.name);
      /** Each leftover to remove, with the rules that claim it, or none if one is blocked. */
      const stale = new Map<TagRecord, Claim[] | undefined>();
      const claim = (name: string, level: number | undefined, usable: boolean) => {
        for (const left of leftovers(rules, name, names)) {
          const claimed = stale.has(left) ? stale.get(left) : [];
          stale.set(left, usable && claimed ? [...claimed, { name, level }] : undefined);
        }
      };

      for (const { name, create, state } of declared) {
        const current = rules.find((rule) => rule.name === name);
        if (state === 'absent') {
          /** The plan shows the roles of a tag rule, so nothing else may be in one it removes. */
          const unshown =
            current !== undefined && (current.create.other || current.create.keys.length > 0);
          claim(name, undefined, !unshown);
          if (unshown) {
            const reason =
              'The rule holds users, groups, roles or deploy keys that the plan cannot show. Remove it by hand.';
            blocked.push(
              blockedOf(target, `${family}.${name}`, null, 'conflict.access-levels', reason),
            );
          } else if (current) remove(current, { name });
          continue;
        }
        const level = LEVELS[create as Level];
        const to = { create };
        const held = current && singleLevel(current);
        const unsafe = current !== undefined && held === undefined;
        claim(name, level, !unsafe);
        if (!current) {
          const risk = creationRisk(name, level, rules);
          add(name, { name, level }, 'create', null, to, risk);
          continue;
        }
        if (held === level) continue;
        if (held === undefined) {
          const reason =
            'The rule allows users, groups, deploy keys or several roles, which cannot be replaced safely. Change it by hand.';
          blocked.push(
            blockedOf(target, `${family}.${name}`, to, 'conflict.access-levels', reason),
          );
          continue;
        }
        const risk = width([level]) > width([held]) ? 'sensitive' : 'normal';
        add(name, { name, level }, 'update', formOf(current), to, risk);
      }
      for (const [left, after] of stale) {
        if (!after) continue;
        remove(left, { name: left.name, after });
      }
      planned.sort((left, right) => Number(!!left.removal) - Number(!!right.removal));
      return { planned, blocked };
    },

    async apply({ reader, writer, target }, planned) {
      const failures = new Map<string, WriteFailure>();
      const id = target.resource.id;
      const io = {
        writer,
        base: `/projects/${id}/protected_tags`,
        list: () => listRules(reader, id),
      };
      const declared = (target.policy.protected_tags ?? []).map((rule) => rule.name);
      for (const { change, data } of planned) {
        const { name, level, after } = data;
        let failure: WriteFailure | undefined;
        const rules = after ? await io.list() : [];
        const missing = after?.find((needed) => {
          const held = rules.find((rule) => rule.name === needed.name);
          if (needed.level === undefined) return held !== undefined;
          return !held || singleLevel(held) !== needed.level;
        });
        if (missing) {
          const message = `The rule ${quote(missing.name)} is not as asked, so the temporary one stays.`;
          failure = { code: 'blocked.prerequisite', message, blocked: true };
        } else if (change.action === 'delete') {
          failure = await steps(io).remove(name);
        } else if (change.action === 'create') {
          failure = await steps(io).add(name, level ?? 0);
        } else {
          failure = await bridge(io, name, level ?? 0, declared);
        }
        /** Every step was already read back, so nothing is left to decide. */
        if (failure) failures.set(change.id, { ...failure, uncertain: false });
      }
      return failures;
    },

    async verify(reader, { resource: project }, planned) {
      const rules = await listRules(reader, project.id);
      const mismatches = new Map<string, string>();
      for (const { change, data } of planned) {
        const held = rules.find((rule) => rule.name === data.name);
        const expected = data.level;
        if (expected === undefined ? !held : held && singleLevel(held) === expected) continue;
        const form = held ? printable(JSON.stringify(formOf(held))) : 'no rule';
        mismatches.set(change.id, `GitLab holds ${form}.`);
      }
      return mismatches;
    },
  };
}
