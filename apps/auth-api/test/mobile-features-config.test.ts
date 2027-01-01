import { resolveMobileFeatures } from "@openbot/contracts/mobile-features";
import { CREDITS_ON, SUBSCRIPTIONS_ON } from "@openbot/contracts/paid-features";
import { expect, it } from "vitest";
import { MOBILE_FEATURE_CONFIG } from "../src/server/mobile-features-config";

it.each(["ios", "android"])("gives %s phones the paid features of the switches", (platform) => {
  expect(resolveMobileFeatures(MOBILE_FEATURE_CONFIG, platform, "1.4.20")).toMatchObject({
    billing: CREDITS_ON,
    browser: true,
    cloudServers: SUBSCRIPTIONS_ON,
  });
});
