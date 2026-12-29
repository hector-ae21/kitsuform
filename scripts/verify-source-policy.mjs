import { readdir, readFile } from 'node:fs/promises';
import { extname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TSDocParser } from '@microsoft/tsdoc';
import ts from 'typescript';

const defaultRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const root = resolve(process.argv[2] ?? defaultRoot);
const codeRoots = ['src', 'bin', 'scripts'];
const codeExtensions = new Set(['.ts', '.js', '.mjs']);
const ignoredDirectories = new Set(['.git', '.test-build', 'build', 'dist', 'node_modules']);
const privateMarkers = ['codex', 'claude', 'perplexity'].map((tool) => `.${tool}`);
const allowedDirectives = new Set();
/**
 * Which files may not name which identifiers, so that every request goes
 * through one module and commands leave printing to the entry point.
 */
const reservedNames = [
  {
    in: /^src[/](?!gitlab[/]client[.]ts$|apply[/])/,
    names: new Set(['createWriter']),
    why: 'only the code that applies gets a client that can write',
  },
  {
    in: /^src[/](?!gitlab[/]client[.]ts$)/,
    names: new Set(['fetch']),
    why: 'only src/gitlab/client.ts sends requests',
  },
  {
    in: /^src[/]commands[/]/,
    names: new Set(['console', 'stdout', 'stderr']),
    why: 'commands return their result and never print',
  },
];
/** British forms that printed and published text spells the American way. */
const britishSpelling =
  /\b(?:organis(?:ation|ations|e|ed|es|ing)|(?:behavi|col|fav|hon|neighb)our(?:s|al|ed|ing)?|catalogue[sd]?|(?:un)?recognis(?:e|ed|es|ing)|(?:un)?(?:labell|cancell)(?:ed|ing)|modell(?:ed|ing)|unmodelling|normalis(?:e|ed|es|ing|ation)|artefacts?|licence[sd]?|analys(?:ed|ing))\b/i;
/** History keeps its words, and tests hold the words this rule rejects. */
const spellingExempt = /^(?:CHANGELOG\.md|package-lock\.json|test\/)/;
const textKinds = new Set([
  ts.SyntaxKind.StringLiteral,
  ts.SyntaxKind.NoSubstitutionTemplateLiteral,
  ts.SyntaxKind.TemplateHead,
  ts.SyntaxKind.TemplateMiddle,
  ts.SyntaxKind.TemplateTail,
]);
const parser = new TSDocParser();
const violations = [];

for (const directory of codeRoots) {
  for (const path of await files(resolve(root, directory))) {
    if (!codeExtensions.has(extname(path))) continue;
    await verifyComments(path);
    await verifyStringSpelling(path);
    await verifyNames(path);
  }
}

for (const path of await files(root)) {
  const extension = extname(path);
  if (!codeExtensions.has(extension) && !['.json', '.md', '.yml', '.yaml'].includes(extension))
    continue;
  const text = await readFile(path, 'utf8');
  if (!codeExtensions.has(extension) && !spellingExempt.test(name(path)))
    verifySpelling(path, text);
  const source = text.replaceAll('\\', '/');
  for (const marker of privateMarkers) {
    if (source.includes(marker))
      violations.push(`${name(path)}: references private planning material`);
  }
}

if (violations.length > 0) {
  throw new Error(
    `Source policy violations:\n${violations.map((violation) => `- ${violation}`).join('\n')}`,
  );
}

console.log('Source comments and public-reference boundaries are valid.');

async function verifyComments(path) {
  const source = await readFile(path, 'utf8');
  const scanner = ts.createScanner(
    ts.ScriptTarget.Latest,
    false,
    path.endsWith('.tsx') || path.endsWith('.jsx')
      ? ts.LanguageVariant.JSX
      : ts.LanguageVariant.Standard,
    source,
  );

  for (const token of tokens(scanner)) {
    if (
      token !== ts.SyntaxKind.SingleLineCommentTrivia &&
      token !== ts.SyntaxKind.MultiLineCommentTrivia
    )
      continue;
    const comment = scanner.getTokenText();
    const location = lineAndColumn(source, scanner.getTokenPos());
    if (allowedDirectives.has(comment.trim())) continue;
    if (token === ts.SyntaxKind.SingleLineCommentTrivia || !comment.startsWith('/**')) {
      violations.push(`${name(path)}:${location}: only TSDoc block comments are permitted`);
      continue;
    }
    for (const message of parser.parseString(comment).log.messages) {
      violations.push(`${name(path)}:${location}: ${message.text}`);
    }
  }
}

/**
 * The tokens of a source. A closing brace that ends a substitution is read
 * again as part of its template, so that text such as `://` inside one is not
 * taken for a comment.
 */
function* tokens(scanner) {
  const templates = [];
  for (let token = scanner.scan(); token !== ts.SyntaxKind.EndOfFileToken; token = scanner.scan()) {
    const open = templates.length - 1;
    if (token === ts.SyntaxKind.TemplateHead) templates.push(0);
    else if (token === ts.SyntaxKind.OpenBraceToken && open >= 0) templates[open] += 1;
    else if (token === ts.SyntaxKind.CloseBraceToken && open >= 0) {
      if (templates[open] > 0) templates[open] -= 1;
      else if (scanner.reScanTemplateToken(false) === ts.SyntaxKind.TemplateTail) templates.pop();
    }
    yield token;
  }
}

async function verifyStringSpelling(path) {
  const source = ts.createSourceFile(
    path,
    await readFile(path, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
  );
  const visit = (node) => {
    if (textKinds.has(node.kind) && britishSpelling.test(node.text)) {
      const location = lineAndColumn(source.text, node.getStart(source));
      violations.push(
        `${name(path)}:${location}: British spelling "${britishSpelling.exec(node.text)[0]}"`,
      );
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
}

async function verifyNames(path) {
  const rules = reservedNames.filter((rule) => rule.in.test(name(path)));
  if (rules.length === 0) return;
  const source = ts.createSourceFile(
    path,
    await readFile(path, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
  );
  const visit = (node) => {
    for (const rule of rules) {
      if (ts.isIdentifier(node) && rule.names.has(node.text)) {
        const location = lineAndColumn(source.text, node.getStart(source));
        violations.push(`${name(path)}:${location}: "${node.text}" is reserved; ${rule.why}`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
}

/** Escaped line breaks, as JSON writes them, do not join a word to the one before. */
function verifySpelling(path, text) {
  text.split('\n').forEach((line, index) => {
    const found = britishSpelling.exec(line.replace(/\\[nrt]/g, ' '));
    if (found) violations.push(`${name(path)}:${index + 1}: British spelling "${found[0]}"`);
  });
}

async function files(directory) {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
  const paths = [];
  for (const entry of entries) {
    if (entry.isDirectory() && ignoredDirectories.has(entry.name)) continue;
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) paths.push(...(await files(path)));
    if (entry.isFile()) paths.push(path);
  }
  return paths;
}

function lineAndColumn(source, position) {
  const before = source.slice(0, position);
  const line = before.split('\n').length;
  const lastBreak = before.lastIndexOf('\n');
  return `${line}:${position - lastBreak}`;
}

function name(path) {
  return relative(root, path).replaceAll('\\', '/');
}
