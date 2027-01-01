import { resolveMobileFeatures } from "@openbot/contracts/mobile-features";
import { expect, it } from "vitest";
import { MOBILE_FEATURE_CONFIG } from "../src/server/mobile-features-config";

it.each(["ios", "android"])("gives %s phones no plans and no credit purchases", (platform) => {
  expect(resolveMobileFeatures(MOBILE_FEATURE_CONFIG, platform, "1.4.20")).toMatchObject({
    billing: false,
    browser: true,
    cloudServers: false,
  });
});
