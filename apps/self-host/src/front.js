const LOCAL_HOSTS = ["account", "localhost", "127.0.0.1"];
const ENGINE_FILE = /^\/_openbot\/game-engine\/(\d+(?:\.\d+)+\/[a-zA-Z]+(?:\.[a-z]+)*\.(js|wasm|txt))$/;
const ENGINE_TYPES = {
  js: "text/javascript; charset=utf-8",
  wasm: "application/wasm",
  txt: "text/plain; charset=utf-8",
};
const UPDATE_FILE =
  /^\/_openbot\/updates\/(latest[a-z0-9-]*\.yml|LucidBot-[\w.+-]+\.(?:zip|dmg|exe|AppImage)(?:\.blockmap)?)$/;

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
    "Content-Type": file.endsWith(".yml") ? "text/yaml; charset=utf-8" : "application/octet-stream",
    "X-Content-Type-Options": "nosniff",
  });
  for (const name of ["Content-Length", "Content-Range"]) {
    const value = found.headers.get(name);
    if (value) headers.set(name, value);
  }
  return new Response(found.body, { status: found.status, headers });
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
  fetch(request, { ACCOUNT, ACCOUNT_HOST, ENGINE, MOVED_PAGES, PHONE_UPDATES, UPDATES }) {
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
    if (request.headers.get("X-Forwarded-Proto") === "https") url.protocol = "https:";
    return ACCOUNT.fetch(new Request(url, request), { cf: {} });
  },
};
