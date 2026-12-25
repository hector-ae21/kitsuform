/** Reading a public SSH key. */

import { createHash } from 'node:crypto';

const LINE =
  /^(ssh-rsa|ssh-dss|ssh-ed25519|ecdsa-sha2-nistp(?:256|384|521)|sk-ssh-ed25519@openssh\.com|sk-ecdsa-sha2-nistp256@openssh\.com) +([A-Za-z0-9+/]+={0,2})(?: [^\r\n]*)?\r?\n?$/;

/**
 * The SHA-256 fingerprint of a public key, as `ssh-keygen -l` writes it.
 *
 * @returns `undefined` when the text is not one public key.
 */
export function fingerprintOf(key: string): string | undefined {
  const [, type = '', data = ''] = LINE.exec(key.trim()) ?? [];
  const blob = Buffer.from(data, 'base64');
  const named = Buffer.alloc(4);
  named.writeUInt32BE(type.length);
  const start = Buffer.concat([named, Buffer.from(type)]);
  if (type === '' || !blob.subarray(0, start.length).equals(start)) return undefined;
  return `SHA256:${createHash('sha256').update(blob).digest('base64').replace(/=+$/, '')}`;
}
