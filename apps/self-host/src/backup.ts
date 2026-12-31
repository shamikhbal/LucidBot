import { copyFileSync, mkdirSync, readdirSync, renameSync, rmSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { backup, DatabaseSync } from "node:sqlite";

const KEPT_BACKUPS = 14;
const TEMPORARY = /^v3\/(?:cache|ratelimit)\//u;
const BACKUP_NAME = /^\d{4}-\d{2}-\d{2}T\d{6}Z$/u;

export async function backUp(data: string, backups: string, now = new Date()): Promise<string> {
  const name = now
    .toISOString()
    .replaceAll(":", "")
    .replace(/\.\d+Z$/u, "Z");
  const target = join(backups, name);
  const partial = `${target}.partial`;
  const files = readdirSync(data, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(data, join(entry.parentPath, entry.name)))
    .filter((file) => !TEMPORARY.test(file));
  const databases = files.filter((file) => file.endsWith(".sqlite"));
  const blobs = files.filter((file) => !/\.sqlite(?:-shm|-wal)?$/u.test(file));
  for (const file of files) mkdirSync(dirname(join(partial, file)), { recursive: true, mode: 0o700 });
  for (const file of databases) {
    const source = new DatabaseSync(join(data, file));
    try {
      await backup(source, join(partial, file));
    } finally {
      source.close();
    }
  }
  for (const file of blobs) copyFileSync(join(data, file), join(partial, file));
  renameSync(partial, target);
  const old = readdirSync(backups)
    .filter((entry) => BACKUP_NAME.test(entry))
    .sort()
    .slice(0, -KEPT_BACKUPS);
  for (const entry of old) rmSync(join(backups, entry), { recursive: true });
  return target;
}

if (import.meta.main) {
  const { SELF_HOST_DATA, SELF_HOST_BACKUPS } = process.env;
  if (!SELF_HOST_DATA || !SELF_HOST_BACKUPS) throw new Error("Set SELF_HOST_DATA and SELF_HOST_BACKUPS.");
  process.stdout.write(`${await backUp(SELF_HOST_DATA, SELF_HOST_BACKUPS)}\n`);
}
