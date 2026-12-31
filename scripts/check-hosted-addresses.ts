import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { z } from "zod";

const ROOT = resolve(import.meta.dirname, "..");
const BASELINE = join(ROOT, "tools/hosted-addresses/baseline.json");
const ADDRESS =
  /(?:[a-z0-9_-]+\\?\.)*openbot\\?\.(?:\(\?:)?(?:run|site)\b|openbot-hub|nightly-labs\/openbot|internal9671\.workers\.dev/giu;
const REGEX_SYNTAX = /\\|\(\?:/gu;
const SHIPPED_PATHS = [
  "src",
  "packages",
  "apps",
  "remote",
  "docker",
  "build",
  "nix",
  "resources",
  "marketplace",
  "scripts",
  "*.lock.json",
  "electron-builder*.yml",
  "electron.vite.config.ts",
  "package.json",
  ":!scripts/check-hosted-addresses.ts",
  ":!scripts/*-e2e*",
  ":!*.test.*",
  ":!*.stories.*",
  ":!apps/auth-api/test",
  ":!*README.md",
  ":!*AGENTS.md",
  ":!*CHANGELOG.md",
  ":!*/changelog.d/*",
];
const Baseline = z.record(z.string(), z.record(z.string(), z.number().int().positive()));
type Counts = z.infer<typeof Baseline>;

function shippedFiles(): string[] {
  const args = ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", ...SHIPPED_PATHS];
  const result = spawnSync("git", args, { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`git ls-files failed: ${result.stderr}`);
  const files = result.stdout.split("\0").filter((path) => path !== "" && existsSync(join(ROOT, path)));
  if (files.length === 0) throw new Error("git ls-files found no shipped files.");
  return files.sort();
}

function currentCounts(): Counts {
  const counts: Counts = {};
  for (const path of shippedFiles()) {
    const found: Record<string, number> = {};
    for (const [match] of readFileSync(join(ROOT, path), "latin1").matchAll(ADDRESS)) {
      const address = match.toLowerCase().replaceAll(REGEX_SYNTAX, "");
      found[address] = (found[address] ?? 0) + 1;
    }
    const addresses = Object.entries(found).sort(([left], [right]) => (left < right ? -1 : 1));
    if (addresses.length > 0) counts[path] = Object.fromEntries(addresses);
  }
  return counts;
}

function differences(baseline: Counts, current: Counts): { added: string[]; removed: string[] } {
  const added: string[] = [];
  const removed: string[] = [];
  for (const path of new Set([...Object.keys(baseline), ...Object.keys(current)])) {
    const before = baseline[path] ?? {};
    const after = current[path] ?? {};
    for (const address of new Set([...Object.keys(before), ...Object.keys(after)])) {
      const was = before[address] ?? 0;
      const now = after[address] ?? 0;
      if (now !== was) (now > was ? added : removed).push(`${path}: ${address} (${was} -> ${now})`);
    }
  }
  return { added, removed };
}

const current = currentCounts();
const total = Object.values(current)
  .flatMap((addresses) => Object.values(addresses))
  .reduce((sum, count) => sum + count, 0);
if (process.argv.includes("--update")) {
  writeFileSync(BASELINE, `${JSON.stringify(current, null, 2)}\n`);
  process.stdout.write(`Saved ${total} references in ${Object.keys(current).length} files.\n`);
} else {
  const { added, removed } = differences(Baseline.parse(JSON.parse(readFileSync(BASELINE, "utf8"))), current);
  if (added.length > 0) {
    process.stderr.write(`New references to an OpenBot-hosted address:\n  ${added.join("\n  ")}\n`);
  }
  if (removed.length > 0) {
    process.stderr.write(
      `These references are gone. Run "bun scripts/check-hosted-addresses.ts --update":\n  ${removed.join("\n  ")}\n`,
    );
  }
  if (added.length + removed.length > 0) process.exitCode = 1;
  else process.stdout.write(`No new references. ${total} are left in ${Object.keys(current).length} files.\n`);
}
