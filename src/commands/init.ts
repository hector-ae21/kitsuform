import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfig } from '../config/load.js';
import { KitsuformError } from '../errors.js';
import { openSession } from '../plan/session.js';
import { snapshotGroup } from '../plan/snapshot.js';
import { quote } from '../report/format.js';
import type { CliArguments, CommandResult, Runtime } from '../types/index.js';

/** Refuse to hand out a file that the loader would not take. */
function checkLoads(yaml: string, now: number): void {
  const directory = mkdtempSync(join(tmpdir(), 'kitsuform-'));
  try {
    const file = join(directory, 'kitsuform.yml');
    writeFileSync(file, yaml);
    loadConfig(file, now);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

function writeNew(path: string, yaml: string): void {
  try {
    writeFileSync(path, yaml, { flag: 'wx' });
  } catch (error) {
    const exists = (error as NodeJS.ErrnoException).code === 'EEXIST';
    throw new KitsuformError(
      exists
        ? `${quote(path)} already exists. Nothing was written; choose another name.`
        : `Cannot write ${quote(path)}.`,
      exists ? 'init.exists' : 'init.unwritable',
    );
  }
}

/** `init`: a policy that asks for what a group holds now. */
export async function runInit(args: CliArguments, runtime: Runtime): Promise<CommandResult> {
  const { host, reader, notes } = await openSession({
    host: args.host,
    concurrency: args.concurrency,
    env: runtime.env,
    now: runtime.now,
  });
  const snapshot = await snapshotGroup(reader, args.groups[0] ?? '');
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
    notes: [...notes, ...summary],
    ...(args.out === undefined ? { text: snapshot.yaml.trimEnd() } : {}),
  };
}
