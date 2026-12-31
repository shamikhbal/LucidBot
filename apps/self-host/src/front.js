const LOCAL_HOSTS = ["account", "localhost", "127.0.0.1"];

export default {
  fetch(request, { ACCOUNT, ACCOUNT_HOST }) {
    const url = new URL(request.url);
    if (url.hostname !== ACCOUNT_HOST && !LOCAL_HOSTS.includes(url.hostname)) {
      return new Response("This service does not answer for this host name.\n", { status: 421 });
    }
    if (request.headers.get("X-Forwarded-Proto") === "https") url.protocol = "https:";
    return ACCOUNT.fetch(new Request(url, request), { cf: {} });
  },
};
