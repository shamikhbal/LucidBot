import { execFileSync } from "node:child_process";
import { copyFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type SignOptions, signAsync } from "@electron/osx-sign";

export async function sign(options: SignOptions): Promise<void> {
  const keychain = requiredSetting("LUCIDBOT_MAC_KEYCHAIN");
  const identity = requiredSetting("LUCIDBOT_MAC_IDENTITY");
  const directory = await mkdtemp(join(tmpdir(), "lucidbot-entitlements-"));
  const copies = new Map<string, string>();
  try {
    for (const name of ["entitlements.mac.plist", "entitlements.mac.inherit.plist"]) {
      const copy = join(directory, name);
      await copyFile(join("build", name), copy);
      const key = "com\\.apple\\.security\\.cs\\.disable-library-validation";
      execFileSync("/usr/bin/plutil", ["-replace", key, "-bool", "true", copy]);
      copies.set(name, copy);
    }
    await signAsync({
      ...options,
      identity,
      keychain,
      identityValidation: false,
      optionsForFile: (path) => {
        const fileOptions = options.optionsForFile?.(path) ?? {};
        const { entitlements } = fileOptions;
        const name = typeof entitlements === "string" ? entitlements.split("/").at(-1) : undefined;
        const copy = name === undefined ? undefined : copies.get(name);
        if (!copy) throw new Error(`No entitlements for ${path}.`);
        return { ...fileOptions, entitlements: copy, timestamp: "none" };
      },
    });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

function requiredSetting(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Set ${name}.`);
  return value;
}
