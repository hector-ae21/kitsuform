/**
 * Deploy keys of a project. A key is the one with its fingerprint; its title is
 * shared by every project that has it, and is only written when it is added.
 */

import { record } from '../../gitlab/body.js';
import { ALREADY_TAKEN } from '../../gitlab/errors.js';
import { quote } from '../../report/format.js';
import type {
  Blocked,
  DeployKeyRule,
  Planned,
  Reader,
  ResourceAdapter,
  Target,
  WriteFailure,
} from '../../types/index.js';
import { blockedOf, changeOf } from '../change.js';
import { attempt } from '../write.js';
import { fingerprintOf } from './public-key.js';

/** A deploy key of a project. */
export interface DeployKey {
  readonly id: number;
  readonly title: string;
  readonly canPush: boolean;
  readonly fingerprint: string;
}

/** What a change of a deploy key needs. */
export interface KeyWrite {
  readonly rule: DeployKeyRule;
  readonly fingerprint: string;
  readonly id?: number;
}

const family = 'deploy_keys';

/** Removals of access wait for the rules that name a key to let go of it. */
const RULES = 'protected_branches';

/** The key that names a deploy key in changes and ids. */
export const deployKeyOf = (fingerprint: string): string => `${family}.${fingerprint}`;

/** The deploy keys of a project. */
export async function listKeys(reader: Reader, id: number): Promise<DeployKey[]> {
  const path = `/projects/${id}/deploy_keys`;
  return (await reader.getAll(path)).map((item) => {
    const body = record(item, path);
    return {
      id: Number(body['id']),
      title: String(body['title']),
      canPush: body['can_push'] === true,
      fingerprint: fingerprintOf(String(body['key'] ?? '')) ?? '',
    };
  });
}

/** Create the adapter. */
export function deployKeysAdapter(): ResourceAdapter<readonly DeployKey[], KeyWrite> {
  return {
    family,

    async read(reader, { resource: project, policy }) {
      return policy.deploy_keys?.length ? listKeys(reader, project.id) : [];
    },

    plan(target: Target, keys) {
      const planned: Planned<KeyWrite>[] = [];
      const blocked: Blocked[] = [];
      for (const rule of target.policy.deploy_keys ?? []) {
        const fingerprint = fingerprintOf(rule.key) ?? '';
        const key = deployKeyOf(fingerprint);
        const current = keys.find((entry) => entry.fingerprint === fingerprint);
        const from = current && { title: current.title, can_push: current.canPush };
        const subject = current ? { subjectId: current.id } : {};
        const data = { rule, fingerprint, ...(current ? { id: current.id } : {}) };
        if (rule.state === 'absent') {
          if (!current) continue;
          const change = changeOf(target, key, 'delete', from, null, 'destructive');
          planned.push({
            change: { ...change, ...subject },
            data,
            after: RULES,
            identity: current.id,
          });
          continue;
        }
        if (!current) {
          const to = { title: rule.title, can_push: rule.can_push ?? false };
          const risk = to.can_push ? 'sensitive' : 'normal';
          planned.push({ change: changeOf(target, key, 'create', null, to, risk), data });
          continue;
        }
        if (rule.title !== current.title) {
          blocked.push(
            blockedOf(
              target,
              `${key}.title`,
              { title: rule.title },
              'conflict.shared-title',
              `GitLab holds this key with the title ${quote(current.title)}, which every project that has the key shares. Declare that title.`,
            ),
          );
        }
        const canPush = rule.can_push ?? current.canPush;
        if (canPush === current.canPush) continue;
        const to = { title: current.title, can_push: canPush };
        const change = changeOf(target, key, 'update', from, to, canPush ? 'sensitive' : 'normal');
        planned.push({
          change: { ...change, ...subject },
          data,
          identity: current.id,
          ...(canPush ? {} : { after: RULES }),
        });
      }
      return { planned, blocked };
    },

    async apply({ writer, target }, planned) {
      const failures = new Map<string, WriteFailure>();
      const base = `/projects/${target.resource.id}/deploy_keys`;
      for (const { change, data } of planned) {
        const { rule, id } = data;
        const failure = await attempt(() => {
          if (change.action === 'delete') return writer.delete(`${base}/${id}`);
          const to = change.to as { can_push: boolean };
          if (change.action === 'update') {
            return writer.put(`${base}/${id}`, { can_push: to.can_push });
          }
          return writer.post(base, { title: rule.title, key: rule.key, can_push: to.can_push });
        });
        if (!failure) continue;
        const taken = failure.message.includes(ALREADY_TAKEN);
        const why =
          ' GitLab holds this key already, with another comment or out of reach of the token. Write it with the comment it was first added with, or enable it in the project by hand.';
        failures.set(
          change.id,
          taken ? { ...failure, message: `${failure.message}${why}` } : failure,
        );
      }
      return failures;
    },

    async verify(reader, { resource: project }, planned) {
      const keys = await listKeys(reader, project.id);
      const mismatches = new Map<string, string>();
      for (const { change, data } of planned) {
        const held = keys.find((entry) => entry.fingerprint === data.fingerprint);
        if (change.action === 'delete') {
          if (held) mismatches.set(change.id, 'GitLab still holds the key.');
          continue;
        }
        const asked = change.to as { title: string; can_push: boolean };
        if (held && held.title === asked.title && held.canPush === asked.can_push) continue;
        const form = held
          ? `the key with the title ${quote(held.title)} and ${held.canPush ? '' : 'no '}write access`
          : 'no such key';
        mismatches.set(change.id, `GitLab holds ${form}.`);
      }
      return mismatches;
    },
  };
}
