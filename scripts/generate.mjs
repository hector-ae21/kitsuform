import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { configSchema } from '../dist/config/schema.js';
import {
  AUDIT_FIELDS,
  FILE_FIELDS,
  GROUP_FIELDS,
  GROUP_SETTINGS,
  LISTS,
  PROJECT_FIELDS,
  PROJECT_MAPS,
  SETTINGS,
} from '../dist/config/shape.js';
import { outputSchema, planSchema } from '../dist/report/schema.js';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const check = process.argv.includes('--check');
/** The reference pages that hold key tables, with the tables each one holds. */
const PAGES = {
  'policy-file': ['file', 'group', 'audit', 'project'],
  'group-settings': ['group_settings'],
  'project-settings': ['general', 'features', 'merge', 'ci'],
  'push-rules': ['push_rules'],
  approvals: ['approvals', 'approval_rules'],
  'protected-branches-and-tags': ['protected_branches', 'protected_tags'],
  labels: ['labels'],
  variables: ['variables'],
  webhooks: ['webhooks'],
  'deploy-keys': ['deploy_keys'],
  'protected-environments': ['protected_environments'],
};
/** The version that added each key of a group. */
const GROUP_SINCE = {
  audit: '0.1.0',
  exclude: '0.1.0',
  defaults: '0.1.0',
  types: '0.1.0',
  projects: '0.1.0',
  settings: '0.3.0',
  members: '0.3.0',
  members_mode: '0.3.0',
  shared_with: '0.3.0',
  shared_with_mode: '0.3.0',
  subgroups: '0.3.0',
  variables: '0.4.0',
  webhooks: '0.4.0',
};
/** Text that a page adds to the meaning of a key. */
const NOTES = {
  settings: ' See [group settings](group-settings.md).',
  url_from: ' Available since 1.1.0.',
};
/** Keys of a group whose meaning links to their page. */
const LINKS = { variables: 'variables.md', webhooks: 'webhooks.md' };

const outputs = {
  'schema/config.schema.json': `${JSON.stringify(configSchema(), null, 2)}\n`,
  'schema/output.schema.json': `${JSON.stringify(outputSchema(), null, 2)}\n`,
  'schema/plan.schema.json': `${JSON.stringify(planSchema(), null, 2)}\n`,
  ...(await pages()),
};

const stale = [];
for (const [path, content] of Object.entries(outputs)) {
  if ((await read(path)) === content) continue;
  if (check) stale.push(path);
  else await writeFile(resolve(root, path), content, 'utf8');
}
if (stale.length > 0) {
  console.error(`Stale generated files: ${stale.join(', ')}. Run "npm run generate".`);
  process.exitCode = 1;
} else {
  console.log(check ? 'Generated files are current.' : 'Generated files written.');
}

/** A file with `\n` line ends, or an empty text when it does not exist yet. */
async function read(path) {
  try {
    return (await readFile(resolve(root, path), 'utf8')).replaceAll('\r\n', '\n');
  } catch (error) {
    if (error.code === 'ENOENT') return '';
    throw error;
  }
}

function values(shape) {
  if (shape.kind === 'choice') return shape.values.map((value) => `\`${value}\``).join(', ');
  if (shape.kind === 'boolean') return '`true`, `false`';
  if (shape.kind === 'integer') return `${shape.minimum} to ${shape.maximum}`;
  if (shape.kind === 'const') return `\`${shape.value}\``;
  if (shape.kind === 'texts') {
    return shape.values
      ? `list of ${shape.values.map((v) => `\`${v}\``).join(', ')}`
      : 'list of texts';
  }
  if (shape.kind === 'list') return 'list of entries';
  if (shape.kind === 'branches') return '`all protected`, or a list of branch names';
  if (shape.kind === 'access') {
    const counted = shape.counted ? ', each with `required`' : '';
    const list = `list of \`level\`, \`user\` or \`group\` entries${counted}`;
    const roles = shape.levels.map((value) => `\`${value}\``).join(', ');
    return shape.single ? `${roles}, or a ${list}` : list;
  }
  if (shape.kind === 'text') {
    return shape.maxLength ? `text, at most ${shape.maxLength} characters` : 'text';
  }
  return 'mapping';
}

/** The rows of a table of keys, with the attribute GitLab holds or the version that added each. */
function table(fields, { attribute = false, since } = {}) {
  const head = ['Key', ...(attribute ? ['GitLab attribute'] : []), 'Values', 'Meaning'];
  if (since) head.push('Since');
  const rows = Object.entries(fields).map(([key, shape]) => {
    const link = since && LINKS[key];
    const doc = link ? `[${shape.doc.replace(/\.$/, '')}](${link}).` : shape.doc;
    const cells = [
      `\`${key}\``,
      ...(attribute ? [`\`${shape.attribute}\``] : []),
      values(shape),
      `${doc}${NOTES[key] ?? ''}`,
    ];
    if (since) {
      if (!since[key]) throw new Error(`No version is recorded for the key ${key}`);
      cells.push(since[key]);
    }
    return cells;
  });
  return [head, head.map(() => '---'), ...rows].map((row) => `| ${row.join(' | ')} |`).join('\n');
}

/** The group settings, one row each, with the attribute GitLab holds. */
function groupSettings() {
  const parts = {
    protection_push: 'allowed_to_push',
    protection_merge: 'allowed_to_merge',
    protection_force_push: 'allow_force_push',
    protection_initial_push: 'developer_can_initial_push',
  };
  const attributeOf = (attribute) =>
    parts[attribute] ? `default_branch_protection_defaults.${parts[attribute]}` : attribute;
  return Object.fromEntries(
    Object.entries(GROUP_SETTINGS)
      .flatMap(([name, entry]) =>
        entry.attribute
          ? [[name, entry]]
          : Object.entries(entry).map(([part, shape]) => [`${name}.${part}`, shape]),
      )
      .map(([name, shape]) => [name, { ...shape, attribute: attributeOf(shape.attribute) }]),
  );
}

function tables() {
  const attribute = true;
  return {
    file: table(FILE_FIELDS),
    group: table(
      Object.fromEntries(Object.keys(GROUP_SINCE).map((key) => [key, GROUP_FIELDS[key]])),
      { since: GROUP_SINCE },
    ),
    audit: table(AUDIT_FIELDS),
    project: table(PROJECT_FIELDS),
    group_settings: table(groupSettings(), { attribute }),
    ...Object.fromEntries(
      Object.entries({ ...SETTINGS, ...PROJECT_MAPS }).map(([name, fields]) => [
        name,
        table(fields, { attribute }),
      ]),
    ),
    ...Object.fromEntries(
      Object.entries(LISTS).map(([name, shape]) => [name, table(shape.fields)]),
    ),
  };
}

/** Every page of `PAGES` with its tables written between their markers. */
async function pages() {
  const generated = tables();
  const missing = Object.keys(generated).filter(
    (name) => !Object.values(PAGES).some((names) => names.includes(name)),
  );
  if (missing.length > 0) throw new Error(`No page holds the keys of ${missing.join(', ')}`);
  const unknown = Object.keys(GROUP_FIELDS).filter((key) => !(key in GROUP_SINCE));
  if (unknown.length > 0) {
    throw new Error(`No version is recorded for the key ${unknown.join(', ')}`);
  }

  const written = {};
  for (const [page, names] of Object.entries(PAGES)) {
    const path = `docs/en/reference/${page}.md`;
    let text = await read(path);
    for (const name of names) {
      const start = `<!-- keys:${name}:start -->`;
      const end = `<!-- keys:${name}:end -->`;
      const from = text.indexOf(start);
      const to = text.indexOf(end);
      if (!generated[name] || from < 0 || to < from) {
        throw new Error(`${path} has lost the key markers of ${name}`);
      }
      text = `${text.slice(0, from + start.length)}\n${generated[name]}\n${text.slice(to)}`;
    }
    written[path] = text;
  }
  return written;
}
