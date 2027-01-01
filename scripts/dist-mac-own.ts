import { execFileSync } from "node:child_process";
import { createHash, randomBytes, X509Certificate } from "node:crypto";
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createOpenBotLogger } from "@openbot/logging";
import { z } from "zod";
import { buildAccountOrigin, serviceOriginsDefine } from "./service-origins";

const logger = createOpenBotLogger("dist-mac-own");

const BUILDS_PER_PATCH = 1000;

/**
 * Gives each own build a version that is newer than the one before it, also when two builds have the
 * same upstream version. Build 2 of 0.98.1 is 0.98.1002, and build 1 of 0.98.2 is 0.98.2001.
 */
export function ownBuildVersion(upstreamVersion: string, buildNumber: string | undefined): string {
  const match = /^(\d+)\.(\d+)\.(\d+)$/u.exec(upstreamVersion);
  if (!match) throw new Error(`The upstream version ${upstreamVersion} must have three numbers.`);
  if (!buildNumber || !/^[1-9]\d{0,2}$/u.test(buildNumber)) {
    throw new Error(`LUCIDBOT_BUILD_NUMBER must be a number from 1 to ${BUILDS_PER_PATCH - 1}.`);
  }
  return `${match[1]}.${match[2]}.${Number(match[3]) * BUILDS_PER_PATCH + Number(buildNumber)}`;
}

async function main(): Promise<void> {
  if (process.platform !== "darwin") throw new Error("Build the macOS app on a Mac.");
  const accountOrigin = buildAccountOrigin();
  if (!accountOrigin) throw new Error("Set LUCIDBOT_ACCOUNT_ORIGIN and LUCIDBOT_SIGNAL_ORIGIN.");
  serviceOriginsDefine();
  const packageJson = z.object({ version: z.string() }).parse(JSON.parse(await readFile("package.json", "utf8")));
  const version = ownBuildVersion(packageJson.version, process.env.LUCIDBOT_BUILD_NUMBER);
  const signing = process.env.LUCIDBOT_MAC_SIGNING_DIR;
  if (!signing) throw new Error("Set LUCIDBOT_MAC_SIGNING_DIR to the directory with certificate.pem and key.pem.");
  const certificatePath = resolve(signing, "certificate.pem");
  const keyPath = resolve(signing, "key.pem");
  await access(keyPath);
  const certificate = new X509Certificate(await readFile(certificatePath));
  const identity = createHash("sha1").update(certificate.raw).digest("hex").toUpperCase();

  for (const script of [
    "voice:prepare-runtime",
    "prepare:remote-desktop-runtime",
    "verify:remote-desktop-runtime",
    "prepare:cua-driver",
    "build",
  ]) {
    run("bun", ["run", script]);
  }

  const configPath = resolve(".openbot-build/mac-own/electron-builder.json");
  await mkdir(resolve(configPath, ".."), { recursive: true });
  await writeFile(
    configPath,
    JSON.stringify({
      extends: resolve("electron-builder.yml"),
      extraMetadata: { version },
      // The feed answers one range for each request.
      publish: { provider: "generic", url: `${accountOrigin}/_openbot/updates`, useMultipleRangeRequest: false },
      mac: { identity: "-", sign: "./scripts/mac-own-signature.ts", notarize: false },
    }),
  );
  await rm("dist", { recursive: true, force: true });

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
    security("delete-keychain", keychain);
    await rm(keychainDirectory, { recursive: true, force: true });
  }

  run("bun", ["run", "verify:package"], { LUCIDBOT_PACKAGE_VERSION: version });
  run("bun", ["run", "verify:update-artifacts", "macos"]);
  logger.info(`Built LucidBot ${version}. Copy the files of dist to the updates directory, latest-mac.yml last.`);
}

function run(command: string, args: readonly string[], environment: Record<string, string> = {}): void {
  execFileSync(command, args, { stdio: "inherit", env: { ...process.env, ...environment } });
}

function security(...args: readonly string[]): void {
  execFileSync("/usr/bin/security", args, { stdio: ["ignore", "ignore", "pipe"] });
}

if (import.meta.main) await main();
