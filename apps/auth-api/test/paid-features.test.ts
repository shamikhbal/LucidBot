import { Effect } from "effect";
import { expect, it, vi } from "vitest";
import { sqliteD1 } from "../scripts/sqlite-d1";
import { CreditGrants } from "../src/server/credit-grants";
import { createHostedBilling } from "../src/server/hosted-billing";
import { migratedBillingDatabase, migratedDatabase } from "./sqlite-d1";

const switches = vi.hoisted(() => ({ CREDITS_ON: false, SUBSCRIPTIONS_ON: false }));
vi.mock("@openbot/contracts/paid-features", () => ({
  get CREDITS_ON() {
    return switches.CREDITS_ON;
  },
  get SUBSCRIPTIONS_ON() {
    return switches.SUBSCRIPTIONS_ON;
  },
}));

it("gives no welcome credits while credits are off", async () => {
  const main = migratedDatabase();
  const billing = migratedBillingDatabase();
  main.exec(`INSERT INTO users(id, identity_key, email, name, avatar_url, created_at, updated_at)
    VALUES ('user-1', 'email:one@example.test', 'one@example.test', 'One', NULL, 1, 1)`);
  const grants = () => Number(billing.prepare("SELECT COUNT(*) AS count FROM credit_grants").get()?.count);
  const service = new CreditGrants({ database: sqliteD1(main), billing: sqliteD1(billing), now: () => 1_000 });

  switches.CREDITS_ON = false;
  expect(await Effect.runPromise(service.welcome("user-1"))).toBe(false);
  expect(grants()).toBe(0);

  switches.CREDITS_ON = true;
  expect(await Effect.runPromise(service.welcome("user-1"))).toBe(true);
  expect(grants()).toBe(1);
});

it.each([
  { credits: false, subscriptions: false, stripe: false },
  { credits: true, subscriptions: false, stripe: true },
  { credits: false, subscriptions: true, stripe: true },
])("uses a Stripe key only for a switch that is on: %o", ({ credits, subscriptions, stripe }) => {
  switches.CREDITS_ON = credits;
  switches.SUBSCRIPTIONS_ON = subscriptions;
  const bindings = {
    DB: sqliteD1(migratedDatabase()),
    STRIPE_SECRET_KEY: "test",
    HOSTED_SERVERS_ENABLED: "true",
    HOSTED_SERVERS_ALLOWED_USER_IDS: "*",
    HOSTED_SERVER_TEMPLATE: "test",
    BOAT_API_KEY: "test",
    REMOTE_TICKET_PRIVATE_JWK: "test",
  };
  const { billing, hosting } = createHostedBilling(bindings, {
    planChanged: () => Effect.void,
    licenseChanged: () => Effect.void,
    seatChanged: () => Effect.void,
    schedule: () => undefined,
  });
  expect(billing !== null).toBe(stripe);
  expect(hosting.isAvailableFor({ id: "user-1", email: "one@example.test" })).toBe(subscriptions);
});
