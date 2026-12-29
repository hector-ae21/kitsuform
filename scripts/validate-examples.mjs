import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadConfig } from '../dist/index.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const forbiddenIdentities = ['didactika', 'hector-ae21', 'resilientmq'];

/**
 * Extracts the complete policies written inline in a page: the YAML blocks that
 * start a file of their own and import nothing.
 *
 * @param source - Markdown.
 */
export function inlinePolicies(source) {
  const blocks = source.matchAll(/^([ \t]*)```yaml[^\n]*\n([\s\S]*?)^\1```/gmu);
  return [...blocks]
    .map(([, indent, body]) =>
      body
        .split('\n')
        .map((line) => line.slice(indent.length))
        .join('\n'),
    )
    .filter((body) => /^version: 1$/mu.test(body) && !/^imports:/mu.test(body));
}

/**
 * Loads every example policy and every inline policy with the package.
 *
 * @param docs - Documentation directory.
 */
export function validateExamples(docs) {
  const paths = readdirSync(docs, { recursive: true }).map((path) => resolve(docs, path));
  const examples = paths.filter((path) => basename(path) === 'kitsuform.yml');
  const failures = [];
  const check = (name, path) => {
    const source = readFileSync(path, 'utf8').toLowerCase();
    const identity = forbiddenIdentities.find((candidate) => source.includes(candidate));
    if (identity) failures.push(`${name}: contains the non-fictitious identity ${identity}`);
    try {
      loadConfig(path);
    } catch (error) {
      failures.push(`${name}: ${error.message}`);
    }
  };

  for (const path of examples) check(relative(docs, path), path);

  let inline = 0;
  const directory = mkdtempSync(join(tmpdir(), 'kitsuform-docs-'));
  try {
    for (const page of paths.filter((path) => path.endsWith('.md'))) {
      for (const policy of inlinePolicies(readFileSync(page, 'utf8'))) {
        inline += 1;
        const file = join(directory, 'kitsuform.yml');
        writeFileSync(file, policy);
        check(`${relative(docs, page)} (inline)`, file);
      }
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }

  if (failures.length) throw new Error(`Invalid example policies:\n${failures.join('\n')}`);
  return { files: examples.length, inline };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { files, inline } = validateExamples(resolve(root, 'docs'));
  console.log(
    `Validated ${files} example policies and ${inline} inline policies with the package.`,
  );
}
