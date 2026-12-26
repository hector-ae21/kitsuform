/** A project with GitLab Premium, its members and a group to invite. */

import { apply, defaults, plan, world } from './apply-world.js';
import { premium } from './fake-premium.js';
import type { FakeGitLab } from './fake-gitlab.js';

export async function paidWorld() {
  const { fake, project, state } = await world();
  fake.metadata = { version: '19.7.0-ee', enterprise: true, plan: 'premium' };
  const held = premium();
  state.premium = held;
  const ana = fake.account('ana');
  const bo = fake.account('bo');
  const outsider = fake.account('outsider');
  fake.member(project, ana, 40);
  fake.member(project, bo, 30);
  const team = fake.group('team');
  project['shared_with_groups'] = [
    { group_id: team['id'], group_full_path: 'team', group_access_level: 30 },
  ];
  return { fake, project, state, held, ana, bo, outsider, team };
}

/** Apply a policy and give what a second plan still finds. */
export async function settled(fake: FakeGitLab, lines: string, options?: string[]) {
  const file = defaults(lines);
  const applied = await apply(fake, file, options ?? ['--yes', '--allow-destructive']);
  const after = await plan(fake, file);
  return { ...applied, file, after: after.result };
}
