/** Making text from outside safe to show. */

import type { Warning } from '../types/index.js';

/** Delete and the C1 controls, as a part of a character class. */
const CONTROLS = '\\u007f-\\u009f';

/**
 * Bidirectional controls, line and paragraph separators and characters that
 * take no space, as a part of a character class.
 */
const UNSEEN =
  '\\u00ad\\u061c\\u200b\\u200e\\u200f\\u2028-\\u202e\\u2060-\\u2064\\u2066-\\u2069\\ufeff\\u{e0000}-\\u{e007f}';

const INVISIBLE = new RegExp(`^[${UNSEEN}]$`, 'u');
const RAW_IN_JSON = new RegExp(`[${CONTROLS}${UNSEEN}]`, 'gu');

/**
 * Write as `\uXXXX` what {@link printable} escapes and `JSON.stringify` leaves
 * as it is. The text stays the same JSON.
 */
export function escapeJson(json: string): string {
  return json.replace(RAW_IN_JSON, (character) =>
    character
      .split('')
      .map((unit) => `\\u${unit.charCodeAt(0).toString(16).padStart(4, '0')}`)
      .join(''),
  );
}

/**
 * Write every control, bidirectional and format character of a value as its
 * escape, so that a name or a description cannot move the cursor, hide a line
 * or imitate one.
 */
export function printable(value: string): string {
  let rendered = '';
  for (const character of value) {
    const code = character.codePointAt(0) ?? 0;
    if (code < 0x20 || (code >= 0x7f && code <= 0x9f)) {
      rendered += `\\x${code.toString(16).padStart(2, '0')}`;
    } else if (INVISIBLE.test(character)) {
      const hex = code.toString(16).padStart(4, '0');
      rendered += code > 0xffff ? `\\u{${hex}}` : `\\u${hex}`;
    } else {
      rendered += character;
    }
  }
  return rendered;
}

/** {@link printable} for a message whose line breaks are layout. */
export function printableLines(message: string): string {
  return message.split('\n').map(printable).join('\n');
}

/** A value from outside, escaped and quoted, to put inside a message. */
export function quote(value: string): string {
  return `"${printable(value)}"`;
}

const inJson = (text: string): string => JSON.stringify(text).slice(1, -1);

/**
 * Every way a secret may be written in a text: as it is, escaped, JSON-escaped
 * and URL-encoded.
 */
function formsOf(secret: string): string[] {
  const json = inJson(secret);
  /** A lone surrogate cannot be encoded in a URL. */
  const encodable = secret.replace(/\p{Surrogate}/gu, '\ufffd');
  return [
    secret,
    encodeURIComponent(encodable),
    encodeURI(encodable),
    json,
    escapeJson(json),
    printable(secret),
    printableLines(secret),
    printable(json),
    inJson(printable(secret)),
  ];
}

/**
 * Remove every secret from a text in one pass, in all its forms. Where two
 * overlap, or one holds another, all of both is removed.
 */
export function redact(text: string, secrets: readonly (string | undefined)[]): string {
  const forms = new Set(
    secrets.flatMap((secret) => {
      const trimmed = secret?.trim();
      return trimmed ? formsOf(trimmed) : [];
    }),
  );
  const spans: [number, number][] = [];
  for (const form of forms) {
    for (let at = text.indexOf(form); at >= 0; at = text.indexOf(form, at + 1)) {
      spans.push([at, at + form.length]);
    }
  }
  if (spans.length === 0) return text;
  spans.sort(([left], [right]) => left - right);
  let clean = '';
  let end = 0;
  for (const [from, to] of spans) {
    if (from >= end) clean += `${text.slice(end, from)}[redacted]`;
    end = Math.max(end, to);
  }
  return clean + text.slice(end);
}

/** A warning as one line of text. */
export function warningLine({ code, message }: Warning): string {
  return `Warning [${code}]: ${message}`;
}
