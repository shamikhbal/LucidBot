import { Effect } from "effect";
import { routeRequest, type UpdateObject } from "./index";

const PREFIX = "/_openbot/phone-updates";

async function storedObject(files: Fetcher, key: string): Promise<UpdateObject | null> {
  const response = await files.fetch(`http://updates/phone/${key}`);
  if (response.status === 404) {
    await response.body?.cancel();
    return null;
  }
  const size = response.headers.get("Content-Length");
  if (!response.ok || !response.body || size === null) throw new Error(`The update file answered ${response.status}.`);
  return {
    body: response.body,
    size: Number(size),
    httpEtag: `"${key.slice(key.lastIndexOf("/") + 1)}"`,
    text: () => response.text(),
  };
}

export default {
  async fetch(request: Request, { FILES }: { FILES: Fetcher }): Promise<Response> {
    const url = new URL(request.url);
    url.pathname = url.pathname.slice(PREFIX.length);
    const UPDATES = { get: (key: string) => storedObject(FILES, key) };
    try {
      return await Effect.runPromise(routeRequest(new Request(url, request), { UPDATES }));
    } catch (error) {
      console.error("The update files cannot be read.", error);
      return new Response("The update server failed.\n", { status: 500 });
    }
  },
};
