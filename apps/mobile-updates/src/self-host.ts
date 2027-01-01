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

function compressedAsset(request: Request, response: Response): Response {
  const isAsset = response.status === 200 && response.headers.get("Content-Type") === "application/octet-stream";
  if (!isAsset || !/\bgzip\b/u.test(request.headers.get("Accept-Encoding") ?? "")) return response;
  const headers = new Headers(response.headers);
  headers.delete("Content-Length");
  headers.set("Content-Encoding", "gzip");
  headers.set("Vary", "Accept-Encoding");
  headers.set("ETag", `W/${headers.get("ETag")}`);
  return new Response(response.body, { headers });
}

export default {
  async fetch(request: Request, { FILES }: { FILES: Fetcher }): Promise<Response> {
    const url = new URL(request.url);
    url.pathname = url.pathname.slice(PREFIX.length);
    const UPDATES = { get: (key: string) => storedObject(FILES, key) };
    try {
      const response = await Effect.runPromise(routeRequest(new Request(url, request), { UPDATES }));
      return compressedAsset(request, response);
    } catch (error) {
      console.error("The update files cannot be read.", error);
      return new Response("The update server failed.\n", { status: 500 });
    }
  },
};
