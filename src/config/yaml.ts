/** Reading YAML without repeating any of its text. */

import { LineCounter, isNode, parseDocument } from 'yaml';
import type { ErrorCode, YAMLError } from 'yaml';

/** What each code of the parser means. Its own messages quote the text, so they are not used. */
const REASONS: Record<ErrorCode, string> = {
  ALIAS_PROPS: 'an alias cannot have an anchor or a tag',
  BAD_ALIAS: 'an alias or an anchor is empty or ambiguous',
  BAD_COLLECTION_TYPE: 'a tag does not fit the collection it is on',
  BAD_DIRECTIVE: 'a directive is not one the parser takes',
  BAD_DQ_ESCAPE: 'a double-quoted value has an invalid escape',
  BAD_INDENT: 'the indentation is wrong',
  BAD_PROP_ORDER: 'an anchor or a tag is in the wrong place',
  BAD_SCALAR_START: 'a plain value starts with a reserved character',
  BLOCK_AS_IMPLICIT_KEY: 'a block collection is used where a key on one line belongs',
  BLOCK_IN_FLOW: 'a block collection is inside [] or {}',
  DUPLICATE_KEY: 'a mapping has the same key twice',
  IMPOSSIBLE: 'the parser cannot read this part',
  KEY_OVER_1024_CHARS: 'a key is too long',
  MISSING_CHAR: 'a character is missing, such as a quote, a bracket, a colon or a space',
  MULTILINE_IMPLICIT_KEY: 'a key runs over more than one line',
  MULTIPLE_ANCHORS: 'a value has two anchors',
  MULTIPLE_DOCS: 'the file holds more than one document',
  MULTIPLE_TAGS: 'a value has two tags',
  NON_STRING_KEY: 'a key is not text',
  RESOURCE_EXHAUSTION: 'the file is nested too deeply',
  TAB_AS_INDENT: 'a tab is used to indent',
  TAG_RESOLVE_FAILED: 'a tag cannot be resolved',
  UNEXPECTED_TOKEN: 'something is where it cannot be',
};

/** A parsed file: its data, what is wrong with it, and where each key is. */
export interface YamlFile {
  readonly value: unknown;
  /** Each as `line: reason`. */
  readonly problems: readonly string[];
  /** The line of a path of keys, or of its closest written parent. */
  lineOf(path: readonly string[]): number;
}

/**
 * Parse one YAML 1.2 document of the core schema. Duplicate keys, unresolved
 * tags, further documents and too many alias expansions are problems.
 */
export function readYaml(raw: string): YamlFile {
  const lines = new LineCounter();
  const document = parseDocument(raw, {
    version: '1.2',
    schema: 'core',
    logLevel: 'error',
    lineCounter: lines,
  });
  const describe = (problem: YAMLError): string =>
    `${problem.linePos?.[0].line ?? 1}: ${REASONS[problem.code]}`;
  const problems = [...document.errors, ...document.warnings].map(describe);

  let value: unknown;
  if (problems.length === 0) {
    try {
      value = document.toJS({ maxAliasCount: 100 });
    } catch {
      problems.push('1: it cannot be turned into data; check its aliases and nesting');
    }
  }

  return {
    value,
    problems,
    lineOf(path) {
      for (let length = path.length; length > 0; length -= 1) {
        const node = document.getIn(path.slice(0, length), true);
        if (isNode(node) && node.range) return lines.linePos(node.range[0]).line;
      }
      return 1;
    },
  };
}
