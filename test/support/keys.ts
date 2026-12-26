/** Public SSH keys that are made up, one per number. */

function part(bytes: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(bytes.length);
  return Buffer.concat([length, bytes]);
}

/** An `ssh-ed25519` public key whose 32 bytes are all `seed`. */
export function publicKey(seed: number, comment = `key-${seed}`): string {
  const blob = Buffer.concat([part(Buffer.from('ssh-ed25519')), part(Buffer.alloc(32, seed))]);
  return `ssh-ed25519 ${blob.toString('base64')} ${comment}`;
}
