/** The merge request approval settings of a project, a feature of GitLab Premium. */

import type { Risk, SettingValue } from '../../types/index.js';
import { mapAdapter } from '../map-settings.js';

/** The value of each key that asks more of a merge request. */
const STRICT: Readonly<Record<string, boolean>> = {
  reset_on_push: true,
  author_approval: false,
  committer_approval: false,
  overrides_per_merge_request: false,
  require_reauthentication: true,
  reset_code_owners: true,
};

const riskOf = (name: string, _from: unknown, to: SettingValue): Risk =>
  to === STRICT[name] ? 'normal' : 'sensitive';

/** Create the adapter. */
export const approvalsAdapter = () =>
  mapAdapter({
    family: 'approvals',
    endpoint: 'approvals',
    noun: 'merge request approval settings',
    mayBeUnset: false,
    riskOf,
    conflict: (after) =>
      after.get('reset_on_push') === true && after.get('reset_code_owners') === true
        ? {
            names: ['reset_on_push', 'reset_code_owners'],
            reason: '"reset_code_owners" needs "reset_on_push" to be false. Declare both.',
          }
        : undefined,
    send: (writer, path, body) => writer.post(path, body),
  });
