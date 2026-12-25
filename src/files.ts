/** Reading a file from outside without trusting its size or kind. */

import { closeSync, constants, fstatSync, openSync, readSync } from 'node:fs';

/**
 * Read a regular file of at most `maximum` bytes. The checks and the read use
 * one descriptor, and no more than one byte over the cap is ever read, so a
 * file that is replaced or grows meanwhile is still refused.
 *
 * @throws When the file cannot be opened or read.
 */
export function readCapped(path: string, maximum: number): { text: string } | { refusal: string } {
  const descriptor = openSync(path, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0));
  try {
    const stats = fstatSync(descriptor);
    if (!stats.isFile()) return { refusal: 'is not a file' };
    const tooLarge = { refusal: `is larger than ${maximum / (1024 * 1024)} MB` };
    if (stats.size > maximum) return tooLarge;
    const buffer = Buffer.alloc(maximum + 1);
    let length = 0;
    let read: number;
    do {
      read = readSync(descriptor, buffer, length, buffer.length - length, null);
      length += read;
    } while (read > 0 && length < buffer.length);
    return length > maximum ? tooLarge : { text: buffer.toString('utf8', 0, length) };
  } finally {
    closeSync(descriptor);
  }
}
