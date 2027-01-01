const LOCAL_HOSTS = ["account", "localhost", "127.0.0.1"];
const ENGINE_FILE = /^\/_openbot\/game-engine\/(\d+(?:\.\d+)+\/[a-zA-Z]+(?:\.[a-z]+)*\.(js|wasm|txt))$/;
const ENGINE_TYPES = {
  js: "text/javascript; charset=utf-8",
  wasm: "application/wasm",
  txt: "text/plain; charset=utf-8",
};
const UPDATE_FILE =
  /^\/_openbot\/updates\/(latest[a-z0-9-]*\.yml|LucidBot-[\w.+-]+\.(?:zip|dmg|exe|AppImage|apk)(?:\.blockmap)?)$/;

const PLUGIN_PICTURE = /^\/social\/plugins\/[\w-]+\.png$/;

const INSTALLER = /^LucidBot-(\d+(?:\.\d+){2,3})-(arm64|x64|x86_64)\.(dmg|exe|AppImage|apk)$/;
const SYSTEMS = { dmg: "macOS", exe: "Windows", AppImage: "Linux", apk: "Android" };
const FILE_TYPES = { yml: "text/yaml; charset=utf-8", apk: "application/vnd.android.package-archive" };
const GUIDES = "https://github.com/shamikhbal/LucidBot/blob/main";

async function engineFile(request, files) {
  const [, file, kind] = ENGINE_FILE.exec(new URL(request.url).pathname) ?? [];
  const found = file && ["GET", "HEAD"].includes(request.method) && (await files.fetch(`http://engine/${file}.gz`));
  if (!found?.ok) return new Response("Not found.\n", { status: 404 });
  return new Response(request.method === "HEAD" ? null : found.body, {
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "public, max-age=86400",
      "Content-Encoding": "gzip",
      "Content-Type": ENGINE_TYPES[kind],
      "Cross-Origin-Resource-Policy": "cross-origin",
      "X-Content-Type-Options": "nosniff",
    },
    encodeBody: "manual",
  });
}

async function updateFile(request, files) {
  const [, file] = UPDATE_FILE.exec(new URL(request.url).pathname) ?? [];
  const range = request.headers.get("Range");
  const found =
    file &&
    ["GET", "HEAD"].includes(request.method) &&
    (await files.fetch(`http://updates/${file}`, { method: request.method, headers: range ? { Range: range } : {} }));
  if (!found?.ok) {
    await found?.body?.cancel();
    return new Response("Not found.\n", { status: found?.status === 416 ? 416 : 404 });
  }
  const headers = new Headers({
    "Accept-Ranges": "bytes",
    "Cache-Control": file.endsWith(".yml") ? "no-store" : "public, max-age=86400, no-transform",
    "Content-Type": FILE_TYPES[file.split(".").at(-1)] ?? "application/octet-stream",
    "X-Content-Type-Options": "nosniff",
  });
  for (const name of ["Content-Length", "Content-Range"]) {
    const value = found.headers.get(name);
    if (value) headers.set(name, value);
  }
  return new Response(found.body, { status: found.status, headers });
}

async function downloadPage(request, files) {
  if (!["GET", "HEAD"].includes(request.method)) return new Response("Use GET.\n", { status: 405 });
  const listing = await files.fetch("http://updates/");
  const installers = (listing.ok ? await listing.json() : [])
    .flatMap(({ name }) => {
      const [, version, chip, kind] = INSTALLER.exec(name) ?? [];
      if (!version) return [];
      const processor = kind !== "dmg" ? chip : chip === "arm64" ? "Apple silicon" : "Intel";
      return [{ name, version, label: `${SYSTEMS[kind]}, ${processor}` }];
    })
    .sort((left, right) => right.version.localeCompare(left.version, "en", { numeric: true }));
  const rows = installers.map(
    ({ name, version, label }) => `<li><a href="/_openbot/updates/${name}">${label}</a> ${version}</li>`,
  );
  const page = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Download LucidBot</title>
<style>:root{color-scheme:light dark}body{font:16px/1.6 system-ui,sans-serif;max-width:36rem;margin:4rem auto;padding:0 1.5rem}</style>
<h1>Download LucidBot</h1>
${rows.length ? `<p>Newest first.</p>\n<ul>\n${rows.join("\n")}\n</ul>` : "<p>This server has no installers yet.</p>"}
<p>LucidBot is not in an app store or the Chrome Web Store. If the list has no app for your phone, build the
<a href="${GUIDES}/apps/mobile/README.md">phone app</a> from the source code. Build the
<a href="${GUIDES}/docs/self-hosting.md#browser-extension">browser extension</a> from the source code too.</p>
<p><a href="/app">Open LucidBot in this browser</a></p>
</html>
`;
  return new Response(request.method === "HEAD" ? null : page, {
    headers: {
      "Cache-Control": "no-store",
      "Content-Security-Policy":
        "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
      "Content-Type": "text/html; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function firstPathPart(pathname) {
  let path = pathname;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    // The account Worker answers for an address with a wrong escape.
  }
  return (path.split("/").find(Boolean) ?? "").toLowerCase();
}

export default {
  fetch(request, { ACCOUNT, ACCOUNT_HOST, ENGINE, MOVED_PAGES, OPENBOT_PICTURES, PHONE_UPDATES, UPDATES }) {
    const url = new URL(request.url);
    if (url.hostname !== ACCOUNT_HOST && !LOCAL_HOSTS.includes(url.hostname)) {
      return new Response("This service does not answer for this host name.\n", { status: 421 });
    }
    if (url.pathname.startsWith("/_openbot/game-engine/")) return engineFile(request, ENGINE);
    if (url.pathname.startsWith("/_openbot/updates/")) return updateFile(request, UPDATES);
    if (url.pathname.startsWith("/_openbot/phone-updates/")) return PHONE_UPDATES.fetch(request);
    const page = firstPathPart(url.pathname);
    if (Object.hasOwn(MOVED_PAGES, page)) {
      return new Response(null, { status: 302, headers: { Location: MOVED_PAGES[page], "Cache-Control": "no-store" } });
    }
    if (OPENBOT_PICTURES.includes(page) && !PLUGIN_PICTURE.test(url.pathname)) {
      return new Response("Not found.\n", { status: 404 });
    }
    if (page === "download") return downloadPage(request, UPDATES);
    if (request.headers.get("X-Forwarded-Proto") === "https") url.protocol = "https:";
    return ACCOUNT.fetch(new Request(url, request), { cf: {} });
  },
};
