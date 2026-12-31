import { mkdirSync, readdirSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { unstable_getMiniflareWorkerOptions } from "wrangler";
import { z } from "zod";
import { applyLocalD1Migrations } from "../../../scripts/local-worker-storage.ts";
import { readLocalRuntimeVars } from "../../auth-api/src/server/runtime-env.ts";
import { backUp } from "./backup.ts";
import { catchEmail } from "./mail-catcher.ts";

const CONFIG = join(dirname(fileURLToPath(import.meta.url)), "../../auth-api/dist/server/wrangler.json");
const setting = z.string().trim().min(1);
const settings = z
  .object({
    SELF_HOST_DATA: setting,
    SELF_HOST_HOST: setting.default("127.0.0.1"),
    SELF_HOST_PORT: z.coerce.number().int().default(3100),
    SELF_HOST_BACKUPS: setting.optional(),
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
  })
  .parse(process.env);
const persistTo = settings.SELF_HOST_DATA;
mkdirSync(persistTo, { recursive: true, mode: 0o700 });
await applyLocalD1Migrations({ config: CONFIG, persistTo });

const { workerOptions, main } = unstable_getMiniflareWorkerOptions(CONFIG);
if (!main) throw new Error("The built Worker has no entry file.");
const { modulesRules: _rules, bindings: builtBindings, ...options } = workerOptions;
const root = dirname(main);
const files = readdirSync(root, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".js"));
const entry = basename(main);
const miniflare = new Miniflare(
  convertV4MiniflareOptions({
    ...options,
    modulesRoot: root,
    modules: [entry, ...files.filter((file) => file !== entry)].map((file) => ({
      type: "ESModule" as const,
      path: join(root, file),
    })),
    host: "127.0.0.1",
    port: 0,
    unsafeDirectSockets: [{ host: settings.SELF_HOST_HOST, port: settings.SELF_HOST_PORT }],
    resourcePersistencePath: join(persistTo, "v3"),
    cf: false,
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
  }),
);
const address = await miniflare.unsafeGetDirectURL();
process.stdout.write(`The account service listens on ${address.origin}\n`);

const worker = await miniflare.getWorker();
let lastMinute = Math.floor(Date.now() / 60_000);
const clock = setInterval(() => {
  const minute = Math.floor(Date.now() / 60_000);
  if (minute === lastMinute) return;
  lastMinute = minute;
  if (settings.SELF_HOST_BACKUPS && minute % 1440 === 0) {
    backUp(persistTo, settings.SELF_HOST_BACKUPS)
      .then((target) => process.stdout.write(`Saved the backup ${target}\n`))
      .catch((error: unknown) => console.error("The backup failed.", error));
  }
  const crons = minute % 5 === 0 ? ["*/1 * * * *", "*/5 * * * *"] : ["*/1 * * * *"];
  for (const cron of crons) {
    worker
      .scheduled({ cron, scheduledTime: new Date(minute * 60_000) })
      .catch((error: unknown) => console.error(`The ${cron} job failed.`, error));
  }
}, 5_000);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    clearInterval(clock);
    void miniflare.dispose().then(() => process.exit(0));
  });
}
