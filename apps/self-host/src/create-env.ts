import { generateKeyPairSync, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [directory, accountHost, signalHost, emails] = process.argv.slice(2);
if (!directory || !accountHost || !signalHost || !emails) {
  throw new Error("Give the directory, the account host name, the Signal host name and the allowed email addresses.");
}

if (["account.env", "signal.env"].some((name) => existsSync(join(directory, name)))) {
  throw new Error(`${directory} already has settings. Move them away first.`);
}

const secret = () => randomBytes(32).toString("hex");
const keyId = "lucidbot-remote-1";
const keyUse = { kid: keyId, alg: "ES256", use: "sig" };
const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const webhook = { REMOTE_AUTH_WEBHOOK_SECRET: secret() };
const account = {
  ...webhook,
  ACCOUNT_HOST: accountHost,
  SIGN_IN_ALLOWED_EMAILS: emails,
  EMAIL_FROM: `account@${accountHost}`,
  SKILLS_ADMIN_TOKEN: secret(),
  SITE_REPORT_HASH_SECRET: secret(),
  REMOTE_TICKET_KEY_ID: keyId,
  REMOTE_TICKET_PRIVATE_JWK: JSON.stringify({ ...privateKey.export({ format: "jwk" }), ...keyUse }),
  REMOTE_TICKET_PUBLIC_JWKS: JSON.stringify({ keys: [{ ...publicKey.export({ format: "jwk" }), ...keyUse }] }),
  REMOTE_SIGNAL_URL: `wss://${signalHost}/v1/signal`,
};
const signal = {
  ...webhook,
  REMOTE_SESSION_SECRET: secret(),
  REMOTE_METRICS_TOKEN: secret(),
  TURN_SHARED_SECRET: secret(),
  TURN_HOST: signalHost,
};
mkdirSync(directory, { recursive: true, mode: 0o700 });
for (const [name, values] of Object.entries({ account, signal })) {
  const lines = Object.entries(values).map(([key, value]) => `${key}='${value}'\n`);
  writeFileSync(join(directory, `${name}.env`), lines.join(""), { flag: "wx", mode: 0o600 });
}
process.stdout.write(`Wrote account.env and signal.env in ${directory}. Keep them private.\n`);
