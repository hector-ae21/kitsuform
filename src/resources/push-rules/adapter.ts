/** The push rules of a project, a feature of GitLab Premium. */

import type { Risk, SettingValue } from '../../types/index.js';
import { mapAdapter } from '../map-settings.js';

/** Whether a change lets more be pushed. */
function riskOf(name: string, from: unknown, to: SettingValue): Risk {
  if (name === 'max_file_size') {
    return to === 0 || (from !== 0 && Number(to) > Number(from)) ? 'sensitive' : 'normal';
  }
  const loosens = typeof to === 'boolean' ? !to : from !== '';
  return loosens ? 'sensitive' : 'normal';
}

/** Create the adapter. */
export const pushRulesAdapter = () =>
  mapAdapter({
    family: 'push_rules',
    endpoint: 'push_rule',
    noun: 'push rules',
    mayBeUnset: true,
    riskOf,
    send: (writer, path, body, exists) =>
      exists ? writer.put(path, body) : writer.post(path, body),
  });
