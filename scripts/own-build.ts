import { execFileSync } from "node:child_process";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import type { Configuration } from "electron-builder";
import { z } from "zod";
import { buildAccountOrigin, serviceOriginsDefine } from "./service-origins";

const BUILDS_PER_PATCH = 1000;
const SYSTEMS = ["darwin", "linux", "win32"] as const;
type System = (typeof SYSTEMS)[number];

interface OwnBuild {
  readonly version: string;
  readonly writeBuilderConfig: (system: System, settings?: Configuration) => Promise<string>;
}

function ownBuildVersion(upstreamVersion: string, buildNumber: string | undefined): string {
  const match = /^(\d+)\.(\d+)\.(\d+)$/u.exec(upstreamVersion);
  if (!match) throw new Error(`The upstream version ${upstreamVersion} must have three numbers.`);
  if (!buildNumber || !/^[1-9]\d{0,2}$/u.test(buildNumber)) {
    throw new Error(`LUCIDBOT_BUILD_NUMBER must be a number from 1 to ${BUILDS_PER_PATCH - 1}.`);
  }
  return `${match[1]}.${match[2]}.${Number(match[3]) * BUILDS_PER_PATCH + Number(buildNumber)}`;
}

export async function readOwnBuild(): Promise<OwnBuild> {
  const accountOrigin = buildAccountOrigin();
  if (!accountOrigin) throw new Error("Set LUCIDBOT_ACCOUNT_ORIGIN and LUCIDBOT_SIGNAL_ORIGIN.");
  serviceOriginsDefine();
  const packageJson = z.object({ version: z.string() }).parse(JSON.parse(await readFile("package.json", "utf8")));
  const version = ownBuildVersion(packageJson.version, process.env.LUCIDBOT_BUILD_NUMBER);
  return {
    version,
    writeBuilderConfig: async (system, settings) => {
      const path = resolve(".openbot-build", `${system}-own`, "electron-builder.json");
      const others = `{${otherSystems(system).join(",")}}`;
      await mkdir(dirname(path), { recursive: true });
      await writeFile(
        path,
        JSON.stringify({
          extends: resolve("electron-builder.yml"),
          extraMetadata: { version },
          publish: { provider: "generic", url: `${accountOrigin}/_openbot/updates`, useMultipleRangeRequest: false },
          files: ["koromix/koffi", "lydell/node-pty"].map((library) => `!node_modules/@${library}-${others}-*/**/*`),
          ...settings,
        }),
      );
      return path;
    },
  };
}

function otherSystems(system: System): readonly System[] {
  return SYSTEMS.filter((candidate) => candidate !== system);
}

export async function removeOtherRuntimes(system: System): Promise<void> {
  for (const other of otherSystems(system)) {
    await rm(resolve("build/remote-desktop-runtime", other), { recursive: true, force: true });
  }
}

export function run(
  command: string,
  args: readonly string[],
  environment: Readonly<Record<string, string>> = {},
): void {
  execFileSync(command, args, { stdio: "inherit", env: { ...process.env, ...environment } });
}
