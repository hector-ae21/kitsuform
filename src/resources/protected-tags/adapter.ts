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
  People,
  Planned,
  Reader,
  ResourceAdapter,
  Risk,
  Target,
  WriteFailure,
  Writer,
} from '../../types/index.js';
import { blockedOf, changeOf, pinsOf } from '../change.js';
import { accessBody, formOfSide, listOf, namedIn, premiumNeed, sideFor } from '../access.js';
import { hasPeople, rolesOnly, sameSide, sideOf, widened } from '../levels.js';
import type { Side } from '../levels.js';
import { NOBODY, readPeople } from '../people.js';
import { isUnlicensed } from '../premium.js';
import { confirm } from '../write.js';

/** A protected tag as GitLab holds it. */
export interface TagRecord {
  readonly name: string;
  readonly create: Side;
}

/** A declared rule that a leftover belongs to, with its level unless it must go. */
interface Claim {
  readonly name: string;
  readonly access?: Side | undefined;
}

/** The tag rules of a project. */
export interface TagState {
  readonly rules: readonly TagRecord[];
  readonly people: People;
}

/** What a change of a tag rule needs. */
export interface TagWrite {
  readonly name: string;
  /** Absent when the rule is removed. */
  readonly access?: Side;
  /**
   * For a leftover temporary rule: the rules that must be as asked before it
   * goes, without access when they must be gone.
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
  const plain =
    !create.other && !hasPeople(create) && create.keys.length === 0 && create.roles.length === 1;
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
function creationRisk(name: string, access: Side, rules: readonly TagRecord[]): Risk {
  const widens = rules.some(
    (rule) => (rule.name.includes('*') || name.includes('*')) && widened(rule.create, access),
  );
  return widens ? 'sensitive' : 'normal';
}

const formOf = (rule: TagRecord, people: People) => ({ create: formOfSide(rule.create, people) });

/** Whether a rule holds exactly this access. */
const holding = (rule: TagRecord, access: Side): boolean =>
  !rule.create.other && sameSide(rule.create, access);

/** What GitLab takes to protect a tag with this access. */
function protection(name: string, access: Side): Record<string, unknown> {
  const [role, ...others] = access.roles;
  const alone = !hasPeople(access) && role !== undefined && others.length === 0;
  return alone
    ? { name, create_access_level: role }
    : { name, allowed_to_create: accessBody(access) };
}

interface Steps {
  readonly writer: Writer;
  readonly base: string;
  readonly list: () => Promise<TagRecord[]>;
}

/** Writes of one rule, each confirmed by reading. */
function steps({ writer, base, list }: Steps) {
  const holds = async (name: string, access: Side) =>
    (await list()).some((rule) => rule.name === name && holding(rule, access));
  return {
    holds,
    add: (name: string, access: Side) =>
      confirm(
        () => writer.post(base, protection(name, access)),
        () => holds(name, access),
      ),
    remove: (name: string) =>
      confirm(
        () => writer.delete(`${base}/${encodeURIComponent(name)}`),
        async () => (await list()).every((rule) => rule.name !== name),
      ),
  };
}

/** What protects a tag once the new rule was not left as asked. */
async function afterFailure(io: Steps, name: string, temporary: string): Promise<string> {
  const beside = `the temporary rule ${quote(temporary)}`;
  let held: TagRecord | undefined;
  try {
    held = (await io.list()).find((rule) => rule.name === name);
  } catch {
    return `GitLab could not be read, so what protects tags matching ${quote(name)} beside ${beside} is not known.`;
  }
  if (!held) return `Tags matching ${quote(name)} are locked by ${beside}.`;
  const form = printable(JSON.stringify(formOf(held, NOBODY)));
  return `Tags matching ${quote(name)} are not locked: GitLab holds ${form} under that name, beside ${beside}.`;
}

/**
 * Replace a rule without a gap. A temporary rule that a stopped run left is
 * used again and not removed here: its removal is a change of the plan. One
 * created here is only removed when the rule it stands for is known to exist.
 */
async function bridge(
  io: Steps,
  name: string,
  access: Side,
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
    const opened = await add(temporary, rolesOnly([0]));
    if (opened) return opened;
  }
  const still = `The temporary rule ${quote(temporary)} is still there.`;

  const removed = await remove(name);
  if (removed) {
    const kept = previous?.create;
    const intact = kept !== undefined && (await holds(name, kept).catch(() => false));
    const refused = removed.uncertain === false;
    if (intact && refused && !left && !(await remove(temporary))) return removed;
    return { code: removed.code, message: `${removed.message} ${still}` };
  }

  const created = await add(name, access);
  if (created) {
    const state = await afterFailure(io, name, temporary);
    const message = `${created.message} ${state} Run "plan" and "apply" again.`;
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
      const declared = policy.protected_tags ?? [];
      if (declared.length === 0) return { rules: [], people: NOBODY };
      const rules = await listRules(reader, project.id);
      const sides = rules
        .filter((rule) => declared.some((entry) => entry.name === rule.name))
        .map((rule) => rule.create);
      const people = await readPeople(reader, project.id, {
        ...namedIn(declared.map((entry) => entry.create)),
        shares: policy.shared_with?.entries.map((entry) => entry.name),
        userIds: sides.flatMap((side) => side.users),
        groupIds: sides.flatMap((side) => side.groups),
      });
      return { rules, people };
    },

    plan(target: Target, { rules, people }, instance) {
      const declared = target.policy.protected_tags ?? [];
      const planned: Planned<TagWrite>[] = [];
      const blocked: Blocked[] = [];
      const add = (
        name: string,
        data: TagWrite,
        pinned: readonly string[],
        ...change: Parameters<typeof changeOf> extends [unknown, unknown, ...infer Rest]
          ? Rest
          : never
      ) =>
        planned.push({
          change: changeOf(target, `${family}.${name}`, ...change),
          data,
          identity: pinned,
          pinned,
        });
      const remove = (rule: TagRecord, data: TagWrite) => {
        const change = changeOf(
          target,
          `${family}.${rule.name}`,
          'delete',
          formOf(rule, people),
          null,
          'sensitive',
        );
        const pinned = pinsOf('from.create', rule.create);
        planned.push({ change, data, removal: true, identity: rule.create, pinned });
      };

      const names = declared.map((rule) => rule.name);
      /** Each leftover to remove, with the rules that claim it, or none if one is blocked. */
      const stale = new Map<TagRecord, Claim[] | undefined>();
      const claim = (name: string, access: Side | undefined, usable: boolean) => {
        for (const left of leftovers(rules, name, names)) {
          const claimed = stale.has(left) ? stale.get(left) : [];
          stale.set(left, usable && claimed ? [...claimed, { name, access }] : undefined);
        }
      };

      for (const { name, create, state } of declared) {
        const current = rules.find((rule) => rule.name === name);
        if (state === 'absent') {
          /** The plan shows the roles of a tag rule, so nothing else may be in one it removes. */
          const unshown =
            current !== undefined &&
            (current.create.other || hasPeople(current.create) || current.create.keys.length > 0);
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
        const listed = listOf(create).length > 0;
        const stop = (code: Blocked['code'], reason: string) =>
          blocked.push(blockedOf(target, `${family}.${name}`, { create }, code, reason));
        const unsafe =
          current !== undefined &&
          (listed
            ? current.create.other || current.create.keys.length > 0
            : singleLevel(current) === undefined);
        const unpaid = instance.edition === 'CE' || isUnlicensed(instance);
        const unlicensed = unpaid ? premiumNeed([create]) : undefined;
        const asked = sideFor(create!, people);
        if (unlicensed || 'code' in asked) {
          claim(name, undefined, false);
          if ('code' in asked && !unlicensed) stop(asked.code, asked.reason);
          else stop('unavailable.setting', unlicensed!);
          continue;
        }
        const access = asked.side;
        claim(name, access, !unsafe);
        const to = { create: listed ? formOfSide(access, people) : create };
        if (!current) {
          const risk = creationRisk(name, access, rules);
          add(name, { name, access }, pinsOf('to.create', access), 'create', null, to, risk);
          continue;
        }
        if (holding(current, access) && current.create.keys.length === 0) continue;
        if (unsafe) {
          stop(
            'conflict.access-levels',
            'The rule allows users, groups, deploy keys or several roles, which cannot be replaced safely. Change it by hand.',
          );
          continue;
        }
        const risk = widened(current.create, access) ? 'sensitive' : 'normal';
        const pinned = [...pinsOf('from.create', current.create), ...pinsOf('to.create', access)];
        add(name, { name, access }, pinned, 'update', formOf(current, people), to, risk);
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
        const { name, access = rolesOnly([0]), after } = data;
        let failure: WriteFailure | undefined;
        const rules = after ? await io.list() : [];
        const missing = after?.find((needed) => {
          const held = rules.find((rule) => rule.name === needed.name);
          if (needed.access === undefined) return held !== undefined;
          return !held || !holding(held, needed.access);
        });
        if (missing) {
          const message = `The rule ${quote(missing.name)} is not as asked, so the temporary one stays.`;
          failure = { code: 'blocked.prerequisite', message, blocked: true };
        } else if (change.action === 'delete') {
          failure = await steps(io).remove(name);
        } else if (change.action === 'create') {
          failure = await steps(io).add(name, access);
        } else {
          failure = await bridge(io, name, access, declared);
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
        const expected = data.access;
        if (expected === undefined ? !held : held && holding(held, expected)) continue;
        const form = held ? printable(JSON.stringify(formOf(held, NOBODY))) : 'no rule';
        mismatches.set(change.id, `GitLab holds ${form}.`);
      }
      return mismatches;
    },
  };
}
