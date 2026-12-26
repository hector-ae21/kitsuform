import { randomBytes } from 'node:crypto';
import { linkSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { readPolicy } from '../config/load.js';
import { KitsuformError } from '../errors.js';
import { openSession } from '../plan/session.js';
import { isUnlicensed } from '../resources/premium.js';
import { snapshotGroup } from '../plan/snapshot.js';
import { quote } from '../report/format.js';
import type { CliArguments, CommandResult, Runtime } from '../types/index.js';

/** Refuse to hand out a file that the loader would not take. */
function checkLoads(yaml: string, now: number): void {
  const directory = mkdtempSync(join(tmpdir(), 'kitsuform-'));
  try {
    const file = join(directory, 'kitsuform.yml');
    writeFileSync(file, yaml);
    readPolicy(file, now);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

function refusal(path: string, exists: boolean): KitsuformError {
  return new KitsuformError(
    exists
      ? `${quote(path)} already exists. Nothing was written; choose another name.`
      : `Cannot write ${quote(path)}.`,
    exists ? 'init.exists' : 'init.unwritable',
  );
}

/**
 * What a file system without hard links answers. Windows gives `EISDIR` for one,
 * such as FAT.
 */
const NO_HARD_LINKS = new Set(['EPERM', 'ENOTSUP', 'EOPNOTSUPP', 'ENOSYS', 'EXDEV', 'EISDIR']);

/** Give the whole content its name in one step, which fails when anything has it. */
function linkNew(path: string, yaml: string): void {
  const temporary = join(dirname(path), `.kitsuform-${randomBytes(8).toString('hex')}.tmp`);
  try {
    writeFileSync(temporary, yaml, { flag: 'wx' });
    linkSync(temporary, path);
  } finally {
    rmSync(temporary, { force: true });
  }
}

/** Create a file, never through a link nor over anything that is there. */
function writeNew(path: string, yaml: string): void {
  try {
    try {
      linkNew(path, yaml);
    } catch (error) {
      if (!NO_HARD_LINKS.has((error as NodeJS.ErrnoException).code ?? '')) throw error;
      writeFileSync(path, yaml, { flag: 'wx' });
    }
  } catch (error) {
    throw refusal(path, (error as NodeJS.ErrnoException).code === 'EEXIST');
  }
}

/** `init`: a policy that asks for what a group holds now. */
export async function runInit(args: CliArguments, runtime: Runtime): Promise<CommandResult> {
  const { host, reader, warnings, client, instance } = await openSession({
    host: args.host,
    concurrency: args.concurrency,
    env: runtime.env,
    now: runtime.now,
    warnings: runtime.warnings,
  });
  const premium = instance.edition !== 'CE' && !isUnlicensed(instance);
  const snapshot = await snapshotGroup(reader, args.groups[0] ?? '', client.token, premium);
  checkLoads(snapshot.yaml, (runtime.now ?? Date.now)());
  if (args.out !== undefined) writeNew(args.out, snapshot.yaml);

  const { omitted, projects, subgroups, never } = snapshot;
  const summary = [
    `Read ${projects} projects and ${subgroups} subgroups.`,
    never,
    ...(omitted.length === 0 ? [] : ['Not written:', ...omitted.map((line) => `  ${line}`)]),
    ...(args.out === undefined ? [] : [`Policy written to ${quote(args.out)}.`]),
  ];
  return {
    host,
    exitCode: 0,
    groups: [],
    warnings,
    notes: summary,
    ...(args.out === undefined ? { text: snapshot.yaml.trimEnd() } : {}),
  };
}
