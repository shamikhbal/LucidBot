import { cpSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { backup, DatabaseSync } from "node:sqlite";

const KEPT_BACKUPS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;
const TEMPORARY = /^v3\/(?:cache|ratelimit)\//u;
const BACKUP_NAME = /^backup-(\d+)$/u;
const PARTIAL = "partial-";

function storedFiles(data: string): string[] {
  return readdirSync(data, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(data, join(entry.parentPath, entry.name)))
    .filter((file) => !TEMPORARY.test(file));
}

function backupTimes(backups: string): number[] {
  return readdirSync(backups)
    .flatMap((name) => BACKUP_NAME.exec(name)?.[1] ?? [])
    .map(Number)
    .sort((first, second) => first - second);
}

export function backupIsDue(backups: string): boolean {
  return Date.now() - (backupTimes(backups).at(-1) ?? 0) >= DAY_MS;
}

export function removePartialBackups(backups: string): void {
  for (const name of readdirSync(backups).filter((entry) => entry.startsWith(PARTIAL))) {
    rmSync(join(backups, name), { recursive: true });
  }
}

export async function backUp(data: string, backups: string): Promise<string> {
  const target = join(backups, `backup-${Date.now()}`);
  const partial = mkdtempSync(join(backups, PARTIAL));
  try {
    for (const file of storedFiles(data).filter((name) => name.endsWith(".sqlite"))) {
      mkdirSync(dirname(join(partial, file)), { recursive: true, mode: 0o700 });
      const source = new DatabaseSync(join(data, file));
      try {
        await backup(source, join(partial, file));
      } finally {
        source.close();
      }
    }
    for (const file of storedFiles(data).filter((name) => !/\.sqlite(?:-shm|-wal)?$/u.test(name))) {
      try {
        cpSync(join(data, file), join(partial, file));
      } catch (error) {
        if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error;
      }
    }
    renameSync(partial, target);
  } finally {
    rmSync(partial, { recursive: true, force: true });
  }
  for (const time of backupTimes(backups).slice(0, -KEPT_BACKUPS)) {
    rmSync(join(backups, `backup-${time}`), { recursive: true });
  }
  return target;
}

if (import.meta.main) {
  const { SELF_HOST_DATA, SELF_HOST_BACKUPS } = process.env;
  if (!SELF_HOST_DATA || !SELF_HOST_BACKUPS) throw new Error("Set SELF_HOST_DATA and SELF_HOST_BACKUPS.");
  process.stdout.write(`${await backUp(SELF_HOST_DATA, SELF_HOST_BACKUPS)}\n`);
}
