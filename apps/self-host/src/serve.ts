import { mkdirSync, readdirSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { unstable_getMiniflareWorkerOptions } from "wrangler";
import { z } from "zod";
import { applyLocalD1Migrations } from "../../../scripts/local-worker-storage.ts";
import { readLocalRuntimeVars } from "../../auth-api/src/server/runtime-env.ts";
import { backUp, backupIsDue, removePartialBackups } from "./backup.ts";
import { catchEmail } from "./mail-catcher.ts";
import { MOVED_PAGES, OPENBOT_PICTURES } from "./moved-pages.ts";

const CONFIG = join(dirname(fileURLToPath(import.meta.url)), "../../auth-api/dist/server/wrangler.json");
const ENGINE = join(dirname(fileURLToPath(import.meta.url)), "../../auth-api/dist/engine");
const PHONE_UPDATES = join(dirname(fileURLToPath(import.meta.url)), "../../auth-api/dist/phone-updates.js");
const FRONT = fileURLToPath(new URL("./front.js", import.meta.url));
const ACCOUNT = "account";
const refused = z
  .undefined({ error: "This setting lets a person who is not in SIGN_IN_ALLOWED_EMAILS sign in." })
  .optional();
const setting = z.string().trim().min(1);
const settings = z
  .object({
    SELF_HOST_DATA: setting,
    SELF_HOST_HOST: setting.default("127.0.0.1"),
    SELF_HOST_PORT: z.coerce.number().int().default(3100),
    SELF_HOST_BACKUPS: setting.optional(),
    SELF_HOST_UPDATES: setting,
    ACCOUNT_HOST: z.hostname().toLowerCase(),
    MAIL_CATCHER_URL: z.url(),
    EMAIL_FROM: setting,
    SIGN_IN_ALLOWED_EMAILS: setting,
    SKILLS_ADMIN_TOKEN: setting,
    SITE_REPORT_HASH_SECRET: setting,
    REMOTE_TICKET_KEY_ID: setting,
    REMOTE_TICKET_PRIVATE_JWK: setting,
    REMOTE_TICKET_PUBLIC_JWKS: setting,
    REMOTE_SIGNAL_URL: setting,
    REMOTE_AUTH_WEBHOOK_URL: setting,
    REMOTE_AUTH_WEBHOOK_SECRET: setting,
    AUTH_EXPOSE_DEVELOPMENT_CODE: refused,
    COMPANY_SIGN_IN_SECRET: refused,
    STORE_REVIEW_EMAIL: refused,
  })
  .parse(process.env);
const persistTo = settings.SELF_HOST_DATA;
mkdirSync(persistTo, { recursive: true, mode: 0o700 });
if (settings.SELF_HOST_BACKUPS) removePartialBackups(settings.SELF_HOST_BACKUPS);
await applyLocalD1Migrations({ config: CONFIG, persistTo });

const { workerOptions, main } = unstable_getMiniflareWorkerOptions(CONFIG);
if (!main) throw new Error("The built Worker has no entry file.");
const { modulesRules: _rules, bindings: builtBindings, ...options } = workerOptions;
const root = dirname(main);
const files = readdirSync(root, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".js"));
const entry = basename(main);
const miniflare = new Miniflare(
  convertV4MiniflareOptions({
    host: "127.0.0.1",
    port: 0,
    resourcePersistencePath: join(persistTo, "v3"),
    cf: false,
    workers: [
      {
        name: "front",
        modules: [{ type: "ESModule", path: FRONT }],
        modulesRoot: dirname(FRONT),
        bindings: { ACCOUNT_HOST: settings.ACCOUNT_HOST, MOVED_PAGES, OPENBOT_PICTURES },
        serviceBindings: {
          ACCOUNT,
          PHONE_UPDATES: "phone-updates",
          ENGINE: { disk: { path: ENGINE, writable: false } },
          UPDATES: { disk: { path: settings.SELF_HOST_UPDATES, writable: false } },
        },
        unsafeDirectSockets: [{ host: settings.SELF_HOST_HOST, port: settings.SELF_HOST_PORT }],
      },
      {
        name: "phone-updates",
        modules: [{ type: "ESModule", path: PHONE_UPDATES }],
        modulesRoot: dirname(PHONE_UPDATES),
        compatibilityDate: "2026-08-18",
        serviceBindings: { FILES: { disk: { path: settings.SELF_HOST_UPDATES, writable: false } } },
      },
      {
        ...options,
        name: ACCOUNT,
        modulesRoot: root,
        modules: [entry, ...files.filter((file) => file !== entry)].map((file) => ({
          type: "ESModule" as const,
          path: join(root, file),
        })),
        bindings: {
          ...z.record(z.string(), z.json()).parse(builtBindings),
          ...readLocalRuntimeVars(process.env),
          EMAIL_SMTP_HOST: "mail-catcher.internal",
          EMAIL_SMTP_PORT: "465",
          EMAIL_SMTP_USERNAME: settings.EMAIL_FROM,
          EMAIL_SMTP_PASSWORD: "mail-catcher",
          SKILLS_ADMIN_TOKEN: settings.SKILLS_ADMIN_TOKEN,
          SIGN_IN_ALLOWED_EMAILS: settings.SIGN_IN_ALLOWED_EMAILS,
        },
        serviceBindings: { EMAIL_RELAY: (request: Request) => catchEmail(settings.MAIL_CATCHER_URL, request) },
      },
    ],
  }),
);
const address = await miniflare.unsafeGetDirectURL("front");
process.stdout.write(`The account service listens on ${address.origin}\n`);

async function runMinute(minute: number): Promise<void> {
  const worker = await miniflare.getWorker(ACCOUNT);
  for (const cron of minute % 5 === 0 ? ["*/1 * * * *", "*/5 * * * *"] : ["*/1 * * * *"]) {
    await worker.scheduled({ cron, scheduledTime: new Date(minute * 60_000) });
  }
}

async function saveDueBackup(backups: string): Promise<void> {
  if (!backupIsDue(backups)) return;
  process.stdout.write(`Saved the backup ${await backUp(persistTo, backups)}\n`);
}

let lastMinute = Math.floor(Date.now() / 60_000);
setInterval(() => {
  const minute = Math.floor(Date.now() / 60_000);
  if (minute === lastMinute) return;
  lastMinute = minute;
  runMinute(minute).catch((error: unknown) => {
    console.error("The scheduled jobs cannot run. The service stops, so that it can start again.", error);
    process.exit(1);
  });
  if (settings.SELF_HOST_BACKUPS && minute % 60 === 0) {
    saveDueBackup(settings.SELF_HOST_BACKUPS).catch((error: unknown) => console.error("The backup failed.", error));
  }
}, 5_000);
