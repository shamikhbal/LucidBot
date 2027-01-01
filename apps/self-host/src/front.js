const LOCAL_HOSTS = ["account", "localhost", "127.0.0.1"];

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
  fetch(request, { ACCOUNT, ACCOUNT_HOST, MOVED_PAGES }) {
    const url = new URL(request.url);
    if (url.hostname !== ACCOUNT_HOST && !LOCAL_HOSTS.includes(url.hostname)) {
      return new Response("This service does not answer for this host name.\n", { status: 421 });
    }
    const page = firstPathPart(url.pathname);
    if (Object.hasOwn(MOVED_PAGES, page)) {
      return new Response(null, { status: 302, headers: { Location: MOVED_PAGES[page], "Cache-Control": "no-store" } });
    }
    if (request.headers.get("X-Forwarded-Proto") === "https") url.protocol = "https:";
    return ACCOUNT.fetch(new Request(url, request), { cf: {} });
  },
};
