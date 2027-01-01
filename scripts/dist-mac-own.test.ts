import { isNewerRelease } from "@openbot/contracts/release-version";
import { describe, expect, it } from "vitest";
import { ownBuildVersion } from "./dist-mac-own";

describe("ownBuildVersion", () => {
  it("is newer for each later build and for each later upstream version", () => {
    const versions = [
      ownBuildVersion("0.98.1", "1"),
      ownBuildVersion("0.98.1", "2"),
      ownBuildVersion("0.98.1", "999"),
      ownBuildVersion("0.98.2", "1"),
      ownBuildVersion("0.99.0", "1"),
    ];
    expect(versions[1]).toBe("0.98.1002");
    for (const [index, version] of versions.slice(1).entries()) {
      expect(isNewerRelease(version, versions[index] ?? "")).toBe(true);
    }
  });

  it("refuses a missing or unsuitable build number", () => {
    for (const build of [undefined, "", "0", "1000", "1.5", "a"]) {
      expect(() => ownBuildVersion("0.98.1", build)).toThrow("LUCIDBOT_BUILD_NUMBER");
    }
    expect(() => ownBuildVersion("0.98.1-beta.1", "1")).toThrow("three numbers");
  });
});
