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
const start = '<!-- keys:start -->';
const end = '<!-- keys:end -->';

const documentation = await read('docs/configuration.md');
const from = documentation.indexOf(start);
const to = documentation.indexOf(end);
if (from < 0 || to < from) throw new Error('docs/configuration.md has lost its key markers');

const outputs = {
  'schema/config.schema.json': `${JSON.stringify(configSchema(), null, 2)}\n`,
  'schema/output.schema.json': `${JSON.stringify(outputSchema(), null, 2)}\n`,
  'schema/plan.schema.json': `${JSON.stringify(planSchema(), null, 2)}\n`,
  'docs/configuration.md': `${documentation.slice(0, from + start.length)}\n${tables()}\n${documentation.slice(to)}`,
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

function table(title, fields, withAttribute = false) {
  const head = withAttribute
    ? ['| Key | GitLab attribute | Values | Meaning |', '| --- | --- | --- | --- |']
    : ['| Key | Values | Meaning |', '| --- | --- | --- |'];
  const rows = Object.entries(fields).map(([key, shape]) => {
    const attribute = withAttribute ? ` \`${shape.attribute}\` |` : '';
    return `| \`${key}\` |${attribute} ${values(shape)} | ${shape.doc} |`;
  });
  return ['', `### ${title}`, '', ...head, ...rows].join('\n');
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
  return [
    table('Top of the file', FILE_FIELDS),
    table('Group', GROUP_FIELDS),
    table('`audit`', AUDIT_FIELDS),
    table('Project entry, besides the settings', PROJECT_FIELDS),
    table('Group settings', groupSettings(), true),
    ...Object.entries(SETTINGS).map(([section, fields]) =>
      table(`Settings: \`${section}\``, fields, true),
    ),
    ...Object.entries(PROJECT_MAPS).map(([name, fields]) =>
      table(`Settings: \`${name}\``, fields, true),
    ),
    ...Object.entries(LISTS).map(([name, shape]) => table(`Entries of \`${name}\``, shape.fields)),
    '',
  ].join('\n');
}
