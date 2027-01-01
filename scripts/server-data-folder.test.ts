import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";

const SCRIPTS = [
  "docker/instances/openbot-instance",
  "scripts/hosting/openbot-container",
  "scripts/hosting/openbot-hosted-server",
  "scripts/hosting/openbot-hosted-update",
];

it.each(SCRIPTS)("%s uses the LucidBot data folders", (path) => {
  const script = readFileSync(resolve(import.meta.dirname, "..", path), "utf8");
  expect(script).toContain("/LucidBot");
  expect(script).not.toMatch(/\.config\}?\/OpenBot|OpenBot\/(?:Agents|Shared)/u);
});
