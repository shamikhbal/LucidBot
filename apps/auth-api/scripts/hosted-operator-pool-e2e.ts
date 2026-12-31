import { join, resolve } from "node:path";
import { BillingService } from "../src/server/billing-service";
import { OPERATOR_HOST_DATA_KEPT_MS } from "../src/server/hosted-server-service";
import { migratedDatabase } from "../test/sqlite-d1";
import { createChecks, reportChecks } from "./e2e-checks";
import { HOSTED_TEST_OWNER, insertHostedTestOwner } from "./hosted-test-owner";
import { hostedServiceUnderTest } from "./hosted-test-service";
import { sqliteD1 } from "./sqlite-d1";

const ROOT = resolve(import.meta.dirname, "../../..");
const OUT = join(ROOT, ".openbot-build", "hosted-operator-pool-e2e");
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const FAR = 400 * DAY;

const { checks, check } = createChecks();

async function run() {
  const database = migratedDatabase();
  const t0 = Date.UTC(2026, 10, 12, 12);
  const clock = { now: t0 };
  insertHostedTestOwner(database);

  const machine = database.prepare(
    "INSERT INTO operator_hosts(host_id, location, product, added_at, removed_at) VALUES (?, ?, ?, 1, ?)",
  );
  for (const [id, location, product, removedAt] of [
    ["leaseweb:101", "AMS-01", "VPS02", null],
    ["leaseweb:102", "AMS-01", "VPS02", null],
    ["leaseweb:103", "AMS-01", "VPS02", null],
    ["leaseweb:104", "AMS-01", "VPS02", null],
    ["leaseweb:105", "WDC-02", "VPS02", null],
    ["leaseweb:106", "SYD-12", "VPS03", null],
    ["leaseweb:107", "AMS-01", "VPS02", 5],
  ] as const) {
    machine.run(id, location, product, removedAt);
  }
  database
    .prepare("UPDATE operator_hosts SET assign_token_hash = 'hash-' || host_id, seen_at = ? WHERE host_id IN (?, ?)")
    .run(t0 - 1000, "leaseweb:101", "leaseweb:104");

  const insert = database.prepare(
    `INSERT INTO hosted_servers(
       server_id, owner_user_id, name, provider_sandbox_id, provider_template, operator_host, retired_sandbox_id,
       size, plan, billing_interval, currency, desired_state, observed_state, observed_error, idempotency_key,
       last_active_at, plan_ended_at, created_at, updated_at
     ) VALUES (?, ?, ?, ?, 'tpl_1', ?, ?, 'default', 'standard', 'month', 'eur', ?, ?, ?, ?, ?, ?, 1, ?)`,
  );
  const subscribe = database.prepare(
    `INSERT INTO billing_subscriptions(
       stripe_subscription_id, user_id, stripe_customer_id, server_id, plan, interval, currency, amount, status,
       current_period_end, cancel_at_period_end, updated_at
     ) VALUES (?, ?, 'cus_1', ?, 'standard', 'month', 'eur', 2900, ?, ?, ?, ?)`,
  );
  const server = (
    id: string,
    state: {
      machine?: string;
      sandboxId?: string;
      desired?: string;
      observed?: string;
      error?: string | null;
      planEndedAt?: number | null;
      status: string;
      periodEnd?: number;
      cancelAtPeriodEnd?: boolean;
    },
  ) => {
    const desired = state.desired ?? "running";
    insert.run(
      id,
      HOSTED_TEST_OWNER.id,
      `Server ${id}`,
      state.sandboxId ?? null,
      state.machine ?? null,
      state.machine ? `bx_old_${id}` : null,
      desired,
      state.observed ?? desired,
      state.error ?? null,
      `key-${id}`,
      t0,
      state.planEndedAt ?? null,
      t0 - 20 * MINUTE,
    );
    subscribe.run(
      `sub_${id}`,
      HOSTED_TEST_OWNER.id,
      id,
      state.status,
      state.periodEnd ?? t0 + FAR,
      state.cancelAtPeriodEnd ? 1 : 0,
      t0,
    );
  };
  server("active", { machine: "leaseweb:101", status: "active" });
  server("cancelling", {
    machine: "leaseweb:102",
    status: "active",
    periodEnd: t0 + 60 * DAY,
    cancelAtPeriodEnd: true,
  });
  server("ended", { machine: "leaseweb:103", status: "canceled" });
  server("old-ended", {
    machine: "leaseweb:105",
    desired: "stopped",
    observed: "stopped",
    error: "plan_ended",
    status: "canceled",
  });
  server("unpaid", { machine: "leaseweb:106", status: "unpaid" });
  server("gone", { machine: "leaseweb:107", desired: "deleted", observed: "deleted", status: "canceled" });
  server("boat-ended", {
    sandboxId: "bx_boat_ended",
    desired: "stopped",
    observed: "stopped",
    error: "plan_ended",
    planEndedAt: t0 - 40 * DAY,
    status: "canceled",
  });
  machine.run("leaseweb:108", "AMS-01", "VPS02", null);
  server("renewed", { machine: "leaseweb:108", status: "canceled" });

  const boatCalls: string[] = [];
  const boatFetch = async (input: string, init: RequestInit) => {
    const path = new URL(input).pathname.replace("/api/v1", "");
    const method = init.method ?? "GET";
    boatCalls.push(`${method} ${path}`);
    if (method === "GET") {
      const sandboxId = decodeURIComponent(path.split("/")[2] ?? "");
      return Response.json({ ok: true, sandbox: { id: sandboxId, state: "archived" } });
    }
    return Response.json({ ok: true });
  };
  const stripeCalls: string[] = [];
  const checkout = { closes: false };
  const billing = new BillingService({
    database: sqliteD1(database),
    billing: sqliteD1(database),
    secretKey: "sk_test_none",
    webhookSecret: null,
    fetch: async (input, init) => {
      const url = new URL(input);
      stripeCalls.push(`${init.method ?? "GET"} ${url.pathname}`);
      if (url.pathname.startsWith("/v1/checkout/sessions/")) {
        return checkout.closes
          ? Response.json({ id: "cs_open", url: null, status: "expired", metadata: {}, subscription: null })
          : Response.json({ error: { type: "api_error" } }, { status: 500 });
      }
      const id = decodeURIComponent(url.pathname.replace("/v1/subscriptions/", ""));
      const stored = database
        .prepare("SELECT server_id, status FROM billing_subscriptions WHERE stripe_subscription_id = ?")
        .get(id);
      if ((init.method ?? "GET") !== "GET" || !stored) {
        return Response.json({ error: { type: "api_error" } }, { status: 500 });
      }
      return Response.json({
        id,
        customer: "cus_1",
        status: stored.status,
        currency: "eur",
        cancel_at_period_end: false,
        metadata: { openbot_user_id: HOSTED_TEST_OWNER.id, openbot_server_id: String(stored.server_id) },
        items: {
          data: [
            {
              id: `si_${id}`,
              current_period_end: Math.floor((t0 - DAY) / 1000),
              price: {
                id: "price_standard",
                lookup_key: "openbot_standard_month",
                metadata: {},
                currency: "eur",
                unit_amount: 2900,
              },
            },
          ],
        },
      });
    },
    now: () => clock.now,
  });
  const { removed, tick } = hostedServiceUnderTest({ database, fetch: boatFetch, clock, billing });
  const row = (serverId: string) =>
    database
      .prepare(
        "SELECT desired_state, observed_state, observed_error, operator_host, plan_ended_at FROM hosted_servers WHERE server_id = ?",
      )
      .get(serverId);
  await tick(t0);
  check(
    "the first check ends the plans, dates each end, and dates an end from before the deploy",
    row("ended")?.desired_state === "stopped" &&
      row("ended")?.plan_ended_at === t0 &&
      row("unpaid")?.desired_state === "stopped" &&
      row("unpaid")?.plan_ended_at === t0 &&
      row("renewed")?.plan_ended_at === t0 &&
      row("old-ended")?.plan_ended_at === t0 &&
      row("boat-ended")?.plan_ended_at === t0 - 40 * DAY,
    {
      ended: row("ended"),
      unpaid: row("unpaid"),
      renewed: row("renewed"),
      oldEnded: row("old-ended"),
      boatEnded: row("boat-ended"),
    },
  );
  database
    .prepare("UPDATE billing_subscriptions SET status = 'active', updated_at = ? WHERE server_id = 'renewed'")
    .run(t0 + 10 * DAY);
  await tick(t0 + 10 * DAY);
  check(
    "a renewal in the 30 days gives the server its plan again",
    row("renewed")?.desired_state === "running",
    row("renewed"),
  );

  const callsBefore = { boat: boatCalls.length, stripe: stripeCalls.length };
  await tick(t0 + OPERATOR_HOST_DATA_KEPT_MS - MINUTE);
  check(
    "one minute before the 30 days, no server is deleted and Stripe gets no subscription read",
    row("ended")?.desired_state === "stopped" &&
      row("old-ended")?.desired_state === "stopped" &&
      !stripeCalls.slice(callsBefore.stripe).some((call) => call.includes("sub_ended")),
    { ended: row("ended"), stripe: stripeCalls.slice(callsBefore.stripe) },
  );

  await tick(t0 + OPERATOR_HOST_DATA_KEPT_MS);
  check(
    "after 30 days, the cron deletes each moved server whose subscription Stripe cancelled",
    row("ended")?.desired_state === "deleted" &&
      row("ended")?.observed_state === "deleted" &&
      row("ended")?.operator_host === "leaseweb:103" &&
      row("old-ended")?.observed_state === "deleted" &&
      stripeCalls.includes("GET /v1/subscriptions/sub_ended") &&
      boatCalls.includes("DELETE /sandboxes/bx_old_ended") &&
      removed.includes("ended") &&
      removed.includes("old-ended"),
    { ended: row("ended"), oldEnded: row("old-ended"), removed, boat: boatCalls.slice(callsBefore.boat) },
  );
  check(
    "an unpaid plan, a renewed plan and a server on boat keep their servers",
    row("unpaid")?.desired_state === "stopped" &&
      row("renewed")?.desired_state === "running" &&
      row("boat-ended")?.desired_state === "stopped" &&
      row("active")?.desired_state === "running" &&
      !removed.includes("unpaid") &&
      !removed.includes("boat-ended") &&
      !boatCalls.includes("DELETE /sandboxes/bx_boat_ended"),
    { unpaid: row("unpaid"), renewed: row("renewed"), boatEnded: row("boat-ended"), removed },
  );

  database
    .prepare(
      "UPDATE hosted_servers SET operator_host = NULL WHERE operator_host IS NOT NULL AND observed_state = 'deleted'",
    )
    .run();
  const late = t0 + 40 * DAY;
  const ended = { desired: "stopped", observed: "stopped", error: "plan_ended", planEndedAt: late - 31 * DAY };
  server("checkout-open", { ...ended, machine: "leaseweb:104", status: "canceled" });
  database.prepare("UPDATE hosted_servers SET checkout_session_id = 'cs_open' WHERE server_id = 'checkout-open'").run();
  server("never-paid", { ...ended, machine: "leaseweb:105", status: "incomplete_expired" });
  await tick(late);
  check(
    "a renewal page that does not close keeps the server, and a first payment that never came ends the plan",
    row("checkout-open")?.desired_state === "stopped" &&
      stripeCalls.includes("POST /v1/checkout/sessions/cs_open/expire") &&
      row("never-paid")?.observed_state === "deleted" &&
      removed.includes("never-paid"),
    { checkoutOpen: row("checkout-open"), neverPaid: row("never-paid"), removed },
  );
  checkout.closes = true;
  await tick(late + 5 * MINUTE);
  check(
    "the next check closes the renewal page and deletes the server",
    row("checkout-open")?.observed_state === "deleted" && removed.includes("checkout-open"),
    row("checkout-open"),
  );
}

await run().catch((error: unknown) => {
  check("the E2E ran to its end", false, error instanceof Error ? error.stack : String(error));
});
if (!(await reportChecks(OUT, checks))) process.exit(1);
