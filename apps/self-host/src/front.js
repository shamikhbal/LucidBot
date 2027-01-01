const LOCAL_HOSTS = ["account", "localhost", "127.0.0.1"];
const ENGINE_FILE = /^\/_openbot\/game-engine\/(\d+(?:\.\d+)+\/[a-zA-Z]+(?:\.[a-z]+)*\.(js|wasm|txt))$/;
const ENGINE_TYPES = {
  js: "text/javascript; charset=utf-8",
  wasm: "application/wasm",
  txt: "text/plain; charset=utf-8",
};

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
  fetch(request, { ACCOUNT, ACCOUNT_HOST, ENGINE, MOVED_PAGES }) {
    const url = new URL(request.url);
    if (url.hostname !== ACCOUNT_HOST && !LOCAL_HOSTS.includes(url.hostname)) {
      return new Response("This service does not answer for this host name.\n", { status: 421 });
    }
    if (url.pathname.startsWith("/_openbot/game-engine/")) return engineFile(request, ENGINE);
    const page = firstPathPart(url.pathname);
    if (Object.hasOwn(MOVED_PAGES, page)) {
      return new Response(null, { status: 302, headers: { Location: MOVED_PAGES[page], "Cache-Control": "no-store" } });
    }
    if (request.headers.get("X-Forwarded-Proto") === "https") url.protocol = "https:";
    return ACCOUNT.fetch(new Request(url, request), { cf: {} });
  },
};
