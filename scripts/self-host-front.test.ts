import { readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MOVED_PAGES, OPENBOT_PICTURES } from "../apps/self-host/src/moved-pages";

const root = path.join(import.meta.dirname, "..");
const ROUTES = path.join(root, "apps/auth-api/src/routes");
const PUBLIC_FILES = path.join(root, "apps/auth-api/public");
const KEPT = [
  ...[".well-known", "api", "health", "oauth", "scim", "v1", "v2"],
  ...[
    "agents",
    "app",
    "artifacts",
    "billing",
    "discord",
    "download",
    "human-check",
    "join",
    "marketplace",
    "mcp",
    "mcp-sign-in",
  ],
  ...["near", "plugins", "slack"],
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
  return front.fetch(new Request(address), { ACCOUNT, ACCOUNT_HOST: "account.test", MOVED_PAGES, OPENBOT_PICTURES });
}

async function openUpdate(file: string, init?: RequestInit): Promise<Response> {
  const { default: front } = await import(path.join(root, "apps/self-host/src/front.js"));
  const UPDATES = {
    fetch: async (address: string, { headers }: { headers: { Range?: string } }) => {
      if (
        !["/latest-mac.yml", "/LucidBot-1.2.3-arm64.zip", "/LucidBot-1.2.3.4-arm64.apk"].includes(
          new URL(address).pathname,
        )
      ) {
        return new Response(null, { status: 404 });
      }
      const [, from, to] = /^bytes=(\d+)-(\d*)$/u.exec(headers.Range ?? "") ?? [];
      if (!from) return new Response("0123456789");
      if (Number(from) > 9) return new Response(null, { status: 416 });
      return new Response("0123456789".slice(Number(from), Number(to) + 1), {
        status: 206,
        headers: { "Content-Range": `bytes ${from}-${to}/10` },
      });
    },
  };
  const request = new Request(`https://account.test/_openbot/updates/${file}`, init);
  return front.fetch(request, { ACCOUNT_HOST: "account.test", MOVED_PAGES, UPDATES });
}

async function openDownloads(names: string[], method = "GET"): Promise<string> {
  const { default: front } = await import(path.join(root, "apps/self-host/src/front.js"));
  const UPDATES = { fetch: async () => Response.json(names.map((name) => ({ name, type: "file" }))) };
  const request = new Request("https://account.test/download/macos/latest", { method });
  const env = { ACCOUNT_HOST: "account.test", MOVED_PAGES, OPENBOT_PICTURES, UPDATES };
  return (await front.fetch(request, env)).text();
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

  it("sends OpenBot's agreements to the repository", async () => {
    for (const page of ["/terms", "/privacy-policy"]) {
      const response = await open(`https://account.test${page}`);
      expect(response.headers.get("Location")).toMatch(/^https:\/\/github\.com\/shamikhbal\/LucidBot/u);
    }
  });

  it("gives only LucidBot's icons and the plugin pictures of the public files", async () => {
    const files = readdirSync(PUBLIC_FILES, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => path.relative(PUBLIC_FILES, path.join(entry.parentPath, entry.name)));
    const plugins = files.filter((file) => file.startsWith("social/plugins/"));
    const given: string[] = [];
    for (const file of files) if ((await open(`https://account.test/${file}`)).ok) given.push(file);
    expect(plugins.length).toBeGreaterThan(0);
    expect(given.sort(), "Add each new picture of OpenBot to OPENBOT_PICTURES, or to this list.").toEqual(
      [
        ...["_headers", "apple-touch-icon.png", "favicon-32x32.png", "favicon.ico", "icon-192x192.png"],
        ...["icon-512x512.png", "robots.txt", "site.webmanifest"],
        ...plugins,
      ].sort(),
    );
  });

  it.each([
    "/openbot-social.png",
    "/openbot-demo.png?v=2",
    "//social/join.jpg",
    "/%73ocial/home.png",
    "/social/plugins/%2e%2e/brand.png",
    "/social/plugins/..%2Fbrand.png",
    "/social/marketplace/agents/dr-eggbot.png",
    "/audience/founders.webp",
    "/email/art-servers.png",
  ])("does not give OpenBot's picture %s", async (picture) => {
    expect((await open(`https://account.test${picture}`)).status).toBe(404);
  });

  it("lists the installers, the newest first", async () => {
    const page = await openDownloads([
      ...["latest-mac.yml", "LucidBot-0.9.2-arm64.dmg", "LucidBot-0.10.0-arm64.dmg", "LucidBot-0.10.0-arm64.zip"],
      ...["LucidBot-0.10.0-arm64.dmg.blockmap", "LucidBot-0.10.0-x64.exe", "LucidBot-0.11.0-beta.1-arm64.dmg", "phone"],
      ...["LucidBot-1.4.20.9-arm64.apk", "LucidBot-1.4.20.10-arm64.apk"],
    ]);
    expect([...page.matchAll(/updates\/([^"]+)">([^<]+)/gu)].map(([, file, label]) => [file, label])).toEqual([
      ["LucidBot-1.4.20.10-arm64.apk", "Android, arm64"],
      ["LucidBot-1.4.20.9-arm64.apk", "Android, arm64"],
      ["LucidBot-0.10.0-arm64.dmg", "macOS, Apple silicon"],
      ["LucidBot-0.10.0-x64.exe", "Windows, x64"],
      ["LucidBot-0.9.2-arm64.dmg", "macOS, Apple silicon"],
    ]);
    expect(await openDownloads([])).toContain("no installers yet");
    expect(await openDownloads([], "HEAD")).toBe("");
    expect(await openDownloads([], "POST")).toBe("Use GET.\n");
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

  it("gives the update files, whole or in part", async () => {
    const whole = await openUpdate("latest-mac.yml");
    expect([whole.status, whole.headers.get("Cache-Control"), await whole.text()]).toEqual([
      200,
      "no-store",
      "0123456789",
    ]);
    const part = await openUpdate("LucidBot-1.2.3-arm64.zip", { headers: { Range: "bytes=2-4" } });
    expect([part.status, part.headers.get("Content-Range"), await part.text()]).toEqual([206, "bytes 2-4/10", "234"]);
    const late = await openUpdate("LucidBot-1.2.3-arm64.zip", { headers: { Range: "bytes=20-" } });
    expect(late.status).toBe(416);
    const phone = await openUpdate("LucidBot-1.2.3.4-arm64.apk");
    expect([phone.status, phone.headers.get("Content-Type")]).toEqual([200, "application/vnd.android.package-archive"]);
    expect(whole.headers.get("Content-Type")).toBe("text/yaml; charset=utf-8");
    expect(part.headers.get("Content-Type")).toBe("application/octet-stream");
  });

  it.each(["", "notes.txt", "private/latest-mac.yml", "..%2Flatest-mac.yml", ".env", "LucidBot-9.9.9-arm64.zip"])(
    "does not give the other update file %j",
    async (file) => {
      expect((await openUpdate(file)).status).toBe(404);
    },
  );

  it("does not change an update file", async () => {
    expect((await openUpdate("latest-mac.yml", { method: "PUT", body: "x" })).status).toBe(404);
  });
});
