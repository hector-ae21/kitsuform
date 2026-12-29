#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ignoreClosedPipes } from './closed-pipe.js';
import { EXIT_USAGE_ERROR, refuse, refuseUnexpected } from './refusal.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const version = () => JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;

/** The major version `engines` declares. npm only warns when it is not met. */
const MINIMUM_NODE_MAJOR = 24;

ignoreClosedPipes();

/** The newest modification time below a directory. */
function newestMtime(dir) {
  let newest = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const path = join(dir, entry.name);
    const mtime = entry.isDirectory() ? newestMtime(path) : statSync(path).mtimeMs;
    if (mtime > newest) newest = mtime;
  }
  return newest;
}

/**
 * Whether the build is older than the source. This command runs `dist/`, so a
 * forgotten build would silently run the previous one. An installed package has
 * no `src/` and is never stale.
 */
function isStale() {
  try {
    const source = newestMtime(join(root, 'src'));
    const dist = join(root, 'dist');
    const built = existsSync(dist) ? newestMtime(dist) : 0;
    return source > built;
  } catch {
    return false;
  }
}

if (Number(process.versions.node.split('.')[0]) < MINIMUM_NODE_MAJOR) {
  refuse(
    `kitsuform requires Node.js ${MINIMUM_NODE_MAJOR} or newer. This is Node.js ${process.versions.node}.`,
    EXIT_USAGE_ERROR,
    'run.unsupported-node',
    version,
  );
} else if (isStale()) {
  refuse(
    'src/ is newer than dist/, and this command runs dist/.\nRun `npm run build` first.',
    EXIT_USAGE_ERROR,
    'run.stale-build',
    version,
  );
} else {
  import('../dist/cli.js')
    .then(({ main }) => main(process.argv.slice(2)))
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error) => {
      refuseUnexpected(error, version);
    });
}
