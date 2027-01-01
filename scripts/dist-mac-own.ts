import { spawnSync } from "node:child_process";
import { createHash, randomBytes, X509Certificate } from "node:crypto";
import { access, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createOpenBotLogger } from "@openbot/logging";
import { readOwnBuild, removeOtherRuntimes, run } from "./own-build";

const logger = createOpenBotLogger("dist-mac-own");

async function main(): Promise<void> {
  if (process.platform !== "darwin") throw new Error("Build the macOS app on a Mac.");
  const { version, writeBuilderConfig } = await readOwnBuild();
  const signing = process.env.LUCIDBOT_MAC_SIGNING_DIR;
  if (!signing) throw new Error("Set LUCIDBOT_MAC_SIGNING_DIR to the directory with certificate.pem and key.pem.");
  const certificatePath = resolve(signing, "certificate.pem");
  const keyPath = resolve(signing, "key.pem");
  await access(keyPath);
  const certificate = new X509Certificate(await readFile(certificatePath));
  const identity = createHash("sha1").update(certificate.raw).digest("hex").toUpperCase();

  await removeOtherRuntimes("darwin");
  for (const script of [
    "voice:prepare-runtime",
    "prepare:remote-desktop-runtime",
    "verify:remote-desktop-runtime",
    "prepare:cua-driver",
    "build",
  ]) {
    run("bun", ["run", script]);
  }

  const configPath = await writeBuilderConfig("mac-own", {
    mac: { identity: "-", sign: "./scripts/mac-own-signature.ts", notarize: false },
  });
  await rm("dist", { recursive: true, force: true });

  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.on(signal, () => {});
  const keychainDirectory = await mkdtemp(join(tmpdir(), "lucidbot-keychain-"));
  const keychain = join(keychainDirectory, "signing.keychain-db");
  const password = randomBytes(24).toString("hex");
  try {
    security("create-keychain", "-p", password, keychain);
    security("set-keychain-settings", keychain);
    security("unlock-keychain", "-p", password, keychain);
    security("import", keyPath, "-k", keychain, "-T", "/usr/bin/codesign");
    security("import", certificatePath, "-k", keychain);
    security("set-key-partition-list", "-S", "apple-tool:,apple:,codesign:", "-s", "-k", password, keychain);
    run("bun", ["run", "electron-builder", "--mac", "--publish", "never", "--config", configPath], {
      LUCIDBOT_MAC_KEYCHAIN: keychain,
      LUCIDBOT_MAC_IDENTITY: identity,
    });
  } finally {
    spawnSync("/usr/bin/security", ["delete-keychain", keychain], { stdio: "ignore" });
    await rm(keychainDirectory, { recursive: true, force: true });
  }

  const app = resolve("dist", process.arch === "arm64" ? "mac-arm64" : "mac", "LucidBot.app");
  run("/usr/bin/codesign", ["--verify", "--deep", "--strict", "-R", `=certificate leaf = H"${identity}"`, app]);
  run("bun", ["run", "verify:package"], { LUCIDBOT_PACKAGE_VERSION: version });
  run("bun", ["run", "verify:update-artifacts", "macos"]);
  logger.info(`Built LucidBot ${version}. Copy dist/LucidBot-* to the updates directory, then dist/latest-mac.yml.`);
}

function security(...args: readonly string[]): void {
  const { status, stderr } = spawnSync("/usr/bin/security", args, {
    encoding: "utf8",
    stdio: ["ignore", "ignore", "pipe"],
  });
  if (status !== 0) throw new Error(`security ${args[0]} failed: ${stderr?.trim() ?? ""}`);
}

if (import.meta.main) await main();
