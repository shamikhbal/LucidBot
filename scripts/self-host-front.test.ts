import { readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MOVED_PAGES } from "../apps/self-host/src/moved-pages";

const root = path.join(import.meta.dirname, "..");
const ROUTES = path.join(root, "apps/auth-api/src/routes");
const KEPT = [
  ...[".well-known", "api", "health", "oauth", "scim", "v1", "v2"],
  ...["agents", "app", "artifacts", "billing", "discord", "human-check", "join", "marketplace", "mcp", "mcp-sign-in"],
  ...["near", "plugins", "report-site", "slack"],
];

function firstPathPart(file: string): string {
  const parts = file
    .replace(/(?:\.lazy)?\.tsx?$/u, "")
    .split(path.sep)
    .filter((part) => !part.startsWith("_"));
  return (parts[0] ?? "").replace(/^index$/u, "").replaceAll(/\[(.)\]/gu, "$1");
}

async function open(address: string): Promise<Response> {
  const { default: front } = await import(path.join(root, "apps/self-host/src/front.js"));
  const ACCOUNT = { fetch: async (request: Request) => new Response(`account ${new URL(request.url).pathname}`) };
  return front.fetch(new Request(address), { ACCOUNT, ACCOUNT_HOST: "account.test", MOVED_PAGES });
}

describe("self-hosted front", () => {
  it("has a decision for each route of the account Worker", () => {
    const files = readdirSync(ROUTES, { recursive: true, encoding: "utf8" }).filter(
      (file) => /\.tsx?$/u.test(file) && !path.basename(file).startsWith("-") && !file.startsWith("__root"),
    );
    const routes = new Set(files.map(firstPathPart));
    const undecided = [...routes].filter((route) => !KEPT.includes(route) && !Object.hasOwn(MOVED_PAGES, route));
    expect(undecided, "Add each new route to MOVED_PAGES, or to KEPT when LucidBot shows it.").toEqual([]);
    expect(KEPT.filter((route) => Object.hasOwn(MOVED_PAGES, route) || !routes.has(route))).toEqual([]);
  });

  it.each([
    "/",
    "/de",
    "/de/pricing",
    "/Pricing/",
    "/?ref=abcdefgh",
    "//news",
    "/%70ricing",
    "/llms-full.txt",
    "/guides/a.md",
  ])("sends OpenBot's page %s to the app", async (page) => {
    const response = await open(`https://account.test${page}`);
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe("/app");
  });

  it("sends OpenBot's agreements and downloads to the repository", async () => {
    for (const page of ["/terms", "/privacy-policy", "/download/macos/latest"]) {
      const response = await open(`https://account.test${page}`);
      expect(response.headers.get("Location")).toMatch(/^https:\/\/github\.com\/shamikhbal\/LucidBot/u);
    }
  });

  it("gives each other page to the account Worker", async () => {
    for (const page of [
      "/app",
      "/join",
      "/v1/me",
      "//v1/me",
      "/%E0%A4%A",
      "/assets/index.js",
      "/constructor",
      "/apple-touch-icon.png",
    ]) {
      expect(await (await open(`https://account.test${page}`)).text()).toBe(`account ${page}`);
    }
  });

  it("refuses an unknown host name before it sends a visitor on", async () => {
    expect((await open("https://other.test/")).status).toBe(421);
  });
});
