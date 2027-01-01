import assert from "node:assert/strict";
import { generateKeyPairSync, randomUUID } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { z } from "zod";

const { ACCOUNT_URL, SIGNAL_URL, MAIL_CATCHER_URL, CHECK_EMAIL, CHECK_SESSION_FILE } = z
  .object({
    ACCOUNT_URL: z.string(),
    SIGNAL_URL: z.string(),
    MAIL_CATCHER_URL: z.string(),
    CHECK_EMAIL: z.string(),
    CHECK_SESSION_FILE: z.string(),
  })
  .parse(process.env);
const messagesSchema = z.object({ messages: z.array(z.object({ ID: z.string() })) });
const messageSchema = z.object({ Text: z.string(), HTML: z.string() });

async function read<T>(response: Response, status: number, schema: z.ZodType<T>): Promise<T> {
  const body = await response.text();
  assert.equal(response.status, status, `${new URL(response.url).pathname} answered ${response.status}: ${body}`);
  return schema.parse(JSON.parse(body));
}

function post(path: string, body: Record<string, string>, token?: string): Promise<Response> {
  return fetch(new URL(path, ACCOUNT_URL), {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
}

async function caughtCode(): Promise<string> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const search = new URL("/api/v1/search", MAIL_CATCHER_URL);
    search.searchParams.set("query", `to:${CHECK_EMAIL}`);
    const { messages } = await read(await fetch(search), 200, messagesSchema);
    const newest = messages[0];
    if (newest) {
      const { Text, HTML } = await read(
        await fetch(new URL(`/api/v1/message/${newest.ID}`, MAIL_CATCHER_URL)),
        200,
        messageSchema,
      );
      assert.doesNotMatch(HTML, /<img|openbot\.run/u, "The email loads an image or links to OpenBot.");
      const code = /\b[2-9A-Z]{4}-[2-9A-Z]{4}\b/u.exec(Text)?.[0];
      if (code) return code;
    }
    await sleep(500);
  }
  throw new Error("The mail catcher has no sign-in code.");
}

async function signIn(): Promise<string> {
  const stranger = await post("/v1/auth/email/start", { email: `stranger-${randomUUID()}@example.com` });
  assert.equal(stranger.status, 400, "A stranger can ask for a sign-in code.");
  const start = await post("/v1/auth/email/start", { email: CHECK_EMAIL });
  const { challengeId } = await read(start, 200, z.object({ challengeId: z.string() }));
  const verify = await post("/v1/auth/email/verify", { challengeId, code: await caughtCode() });
  const { sessionToken } = await read(verify, 200, z.object({ sessionToken: z.string() }));
  writeFileSync(CHECK_SESSION_FILE, sessionToken, { mode: 0o600 });
  return sessionToken;
}

function signalHello(peer: "host" | "client", ticket: string): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(SIGNAL_URL);
    const timer = setTimeout(() => reject(new Error(`Signal did not answer the ${peer}.`)), 10_000);
    socket.onopen = () => socket.send(JSON.stringify({ type: "hello", version: 1, peer, token: ticket }));
    socket.onmessage = (event) => {
      clearTimeout(timer);
      const { type } = z.object({ type: z.string() }).parse(JSON.parse(String(event.data)));
      if (type === "ready") resolve(socket);
      else reject(new Error(`Signal refused the ${peer}: ${type}.`));
    };
    socket.onerror = () => reject(new Error(`The ${peer} cannot reach Signal.`));
  });
}

const health = await fetch(new URL("/health/live", ACCOUNT_URL));
assert.equal(health.status, 200, "The account service is not live.");
const keys = await (await fetch(new URL("/.well-known/jwks.json", ACCOUNT_URL))).text();
assert.doesNotMatch(keys, /"d"/u, "The public key list has a private key.");

for (const [file, type] of [
  ["boot.js", "text/javascript"],
  ["index.wasm", "application/wasm"],
] as const) {
  const engine = await fetch(new URL(`/_openbot/game-engine/4.8/${file}`, ACCOUNT_URL));
  assert.equal(engine.status, 200, `The game engine file ${file} is missing.`);
  assert.ok(engine.headers.get("content-type")?.startsWith(type));
  assert.equal(engine.headers.get("access-control-allow-origin"), "*");
  const bytes = Buffer.from(await engine.arrayBuffer());
  assert.ok(file === "boot.js" ? bytes.includes("Godot") : bytes.subarray(0, 4).equals(Buffer.from("\0asm")), file);
}
process.stdout.write("The game engine files load.\n");

const download = await fetch(new URL("/download", ACCOUNT_URL), { redirect: "manual" });
assert.equal(download.status, 200, "The download page does not open.");
assert.match(await download.text(), /<h1>Download LucidBot<\/h1>/u);

for (const [picture, status] of [
  ["/openbot-social.png", 404],
  ["/social/home.png", 404],
  ["/social/plugins/linear.png", 200],
  ["/icon-512x512.png", 200],
] as const) {
  const response = await fetch(new URL(picture, ACCOUNT_URL));
  assert.equal(response.status, status, `The picture ${picture} answered ${response.status}.`);
}

const phone = await fetch(new URL("/_openbot/phone-updates/manifest", ACCOUNT_URL), {
  headers: {
    "expo-platform": "android",
    "expo-protocol-version": "1",
    "expo-runtime-version": "self-host-check",
    "expo-channel-name": "production",
  },
});
assert.equal(phone.status, 204, "The phone update service does not answer.");

const browser = await fetch(new URL("/api/browser/email/start", ACCOUNT_URL), {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "X-Forwarded-Proto": "https",
    "X-OpenBot-Browser": "1",
    Origin: `https://${new URL(ACCOUNT_URL).host}`,
  },
  body: JSON.stringify({ email: `stranger-${randomUUID()}@example.com` }),
});
assert.match(await browser.text(), /invalid_email/u, "The service refuses a browser behind the HTTPS proxy.");

const known = existsSync(CHECK_SESSION_FILE);
const token = known ? readFileSync(CHECK_SESSION_FILE, "utf8") : await signIn();
const me = await fetch(new URL("/v1/me", ACCOUNT_URL), { headers: { Authorization: `Bearer ${token}` } });
assert.equal((await read(me, 200, z.object({ email: z.string() }))).email, CHECK_EMAIL);
process.stdout.write(known ? "The saved session still works.\n" : "Sign-in works and a stranger is refused.\n");

for (const path of ["/v1/me/billing", "/v1/me/license", "/v1/me/credits", "/v2/hosting/servers"]) {
  const paid = await fetch(new URL(path, ACCOUNT_URL), { headers: { Authorization: `Bearer ${token}` } });
  const { available } = await read(paid, 200, z.object({ available: z.boolean() }));
  assert.equal(available, false, `${path} offers a paid feature.`);
}
const errorSchema = z.object({ error: z.object({ code: z.string() }) });
for (const [path, code] of [
  ["/v1/sites/slots", "credits_unavailable"],
  ["/v1/google-apps/credits", "credits_unavailable"],
  ["/v1/me/credits/checkout", "billing_unavailable"],
  ["/v1/me/license/checkout", "billing_unavailable"],
] as const) {
  assert.equal((await read(await post(path, {}, token), 503, errorSchema)).error.code, code);
}
process.stdout.write("Credits and subscriptions are off.\n");

const hostId = randomUUID();
const host = await read(
  await post("/v2/remote/hosts/register", { hostId, name: "Self-host check", ownerMembershipId: randomUUID() }, token),
  201,
  z.object({ machineToken: z.string() }),
);
const ticketSchema = z.object({ ticket: z.string() });
const hostTicket = await read(
  await post(`/v2/remote/hosts/${hostId}/ticket`, { machineToken: host.machineToken }),
  200,
  ticketSchema,
);
const session = await read(
  await post("/v2/remote/sessions", { hostId }, token),
  201,
  z.object({ sessionId: z.string() }),
);
const { publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const clientPublicKey = publicKey.export({ format: "der", type: "spki" }).toString("base64url");
const clientTicket = await read(
  await post(`/v2/remote/sessions/${session.sessionId}/ticket`, { clientPublicKey }, token),
  200,
  ticketSchema,
);
const hostSocket = await signalHello("host", hostTicket.ticket);
const clientSocket = await signalHello("client", clientTicket.ticket);
const revoked = new Promise<void>((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error("Signal kept a session that the account service ended.")), 10_000);
  clientSocket.onclose = () => {
    clearTimeout(timer);
    resolve();
  };
});
assert.equal((await post(`/v2/remote/sessions/${session.sessionId}/end`, {}, token)).status, 204);
await revoked;
hostSocket.close();
const removed = await fetch(new URL(`/v2/remote/hosts/${hostId}`, ACCOUNT_URL), {
  method: "DELETE",
  headers: { Authorization: `Bearer ${token}` },
});
assert.ok(removed.ok, `The check host stays registered: ${removed.status}.`);
process.stdout.write("A host and a client connect through Signal, and ending the session closes the client.\n");
process.exit(0);
