import { generateKeyPairSync, randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";

const [file, accountHost, signalHost, emails] = process.argv.slice(2);
if (!file || !accountHost || !signalHost || !emails) {
  throw new Error("Give the file, the account host name, the Signal host name and the allowed email addresses.");
}

const secret = () => randomBytes(32).toString("hex");
const keyId = "lucidbot-remote-1";
const keyUse = { kid: keyId, alg: "ES256", use: "sig" };
const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const values = {
  SIGN_IN_ALLOWED_EMAILS: emails,
  EMAIL_FROM: `account@${accountHost}`,
  SKILLS_ADMIN_TOKEN: secret(),
  SITE_REPORT_HASH_SECRET: secret(),
  REMOTE_TICKET_KEY_ID: keyId,
  REMOTE_TICKET_PRIVATE_JWK: JSON.stringify({ ...privateKey.export({ format: "jwk" }), ...keyUse }),
  REMOTE_TICKET_PUBLIC_JWKS: JSON.stringify({ keys: [{ ...publicKey.export({ format: "jwk" }), ...keyUse }] }),
  REMOTE_SIGNAL_URL: `wss://${signalHost}/v1/signal`,
  REMOTE_AUTH_WEBHOOK_SECRET: secret(),
  REMOTE_SESSION_SECRET: secret(),
  REMOTE_METRICS_TOKEN: secret(),
  TURN_SHARED_SECRET: secret(),
  TURN_HOST: signalHost,
};
const lines = Object.entries(values).map(([name, value]) => `${name}='${value}'\n`);
writeFileSync(file, lines.join(""), { flag: "wx", mode: 0o600 });
process.stdout.write(`Wrote ${file}. Keep it private.\n`);
