import { rm } from "node:fs/promises";
import { createOpenBotLogger } from "@openbot/logging";
import { otherSystems, readOwnBuild, removeOtherRuntimes, run } from "./own-build";

const logger = createOpenBotLogger("dist-own");

const TARGETS = {
  linux: { os: "linux", package: ["--linux", "AppImage"], feed: "latest-linux.yml" },
  windows: { os: "win32", package: ["--win", "nsis"], feed: "latest.yml" },
} as const;

async function main(): Promise<void> {
  const name = process.argv[2];
  if (name !== "linux" && name !== "windows") throw new Error("Usage: bun scripts/dist-own.ts <linux|windows>");
  const target = TARGETS[name];
  const { version, writeBuilderConfig } = await readOwnBuild();

  await removeOtherRuntimes(target.os);
  run("bun", ["run", "voice:prepare-runtime", `--target=${target.os}-x64`]);
  run("bun", ["scripts/prepare-remote-desktop-runtime.ts", target.os, "x64"]);
  run("bun", ["run", "verify:remote-desktop-runtime", `--${name}`, "--x64"]);
  run("bun", ["scripts/install-cua-driver.ts", target.os, "x64"]);
  run("bun", ["scripts/install-electron.ts"]);
  run("bun", ["run", "build"]);

  const others = `{${otherSystems(target.os).join(",")}}`;
  const configPath = await writeBuilderConfig(`${name}-own`, {
    files: ["koromix/koffi", "lydell/node-pty"].map((library) => `!node_modules/@${library}-${others}-*/**/*`),
  });
  await rm("dist", { recursive: true, force: true });
  const install = ["install", "--frozen-lockfile", "--ignore-scripts"];
  try {
    run("bun", [...install, `--os=${target.os}`, "--cpu=x64"]);
    run("bun", ["run", "electron-builder", ...target.package, "--x64", "--publish", "never", "--config", configPath]);
  } finally {
    run("bun", install);
  }
  run("bun", ["run", "verify:update-artifacts", name]);
  logger.info(`Built LucidBot ${version}. Copy dist/LucidBot-* to the updates directory, then dist/${target.feed}.`);
}

if (import.meta.main) await main();
