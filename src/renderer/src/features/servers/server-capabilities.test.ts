import { afterEach, expect, it, vi } from "vitest";
import { serverSupportsCapability } from "./server-capabilities";

afterEach(() => vi.unstubAllEnvs());

it("offers site hosting and sharing on this computer only in development", () => {
  expect(serverSupportsCapability(undefined, "studio-share-v1")).toBe(true);
  vi.stubEnv("DEV", false);
  for (const capability of ["hosted-sites-v1", "studio-share-v1", "studio-explore-v1"] as const)
    expect(serverSupportsCapability(undefined, capability)).toBe(false);
  expect(serverSupportsCapability(undefined, "studio-history-v1")).toBe(true);
});
