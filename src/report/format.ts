/** Making text from outside safe to show. */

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

/** A value shorter than this is too common in ordinary text to be removed from it. */
const SHORTEST_CONCEALED = 4;

/** Whether a value read from the environment is long enough to be removed from texts. */
export function isConcealable(value: string): boolean {
  return value.trim().length >= SHORTEST_CONCEALED;
}

/** Remove every secret from a text, in its plain, escaped and JSON-escaped forms. */
export function redact(text: string, secrets: readonly (string | undefined)[]): string {
  let clean = text;
  for (const secret of secrets) {
    const trimmed = secret?.trim();
    if (!trimmed) continue;
    for (const form of [trimmed, JSON.stringify(trimmed).slice(1, -1), printable(trimmed)]) {
      clean = clean.split(form).join('[redacted]');
    }
  }
  return clean;
}
