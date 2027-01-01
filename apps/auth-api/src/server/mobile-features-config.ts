import type { MobileFeatureConfig, MobileLatestVersions } from "@openbot/contracts/mobile-features";
import { CREDITS_ON, SUBSCRIPTIONS_ON } from "@openbot/contracts/paid-features";

const OFF: MobileFeatureConfig["billing"] = { ios: { upTo: "0" }, android: { upTo: "0" } };

const STORE_FEATURE_CONFIG: MobileFeatureConfig = {
  cloudServers: {
    ios: { upTo: "1.4.20" },
    android: { upTo: "1.4.20" },
  },
  browser: {
    ios: { upTo: "1.4.20" },
    android: { upTo: "1.4.20" },
  },
  billing: {
    ios: { upTo: "1.4.20" },
    android: { upTo: "1.4.20" },
  },
  webViewTeamTransport: {
    ios: { upTo: "0" },
    android: { upTo: "0" },
  },
  computerLinkEmail: {
    ios: { upTo: "999999" },
    android: { upTo: "999999" },
  },
};

export const MOBILE_FEATURE_CONFIG: MobileFeatureConfig = {
  ...STORE_FEATURE_CONFIG,
  cloudServers: SUBSCRIPTIONS_ON ? STORE_FEATURE_CONFIG.cloudServers : OFF,
  billing: CREDITS_ON ? STORE_FEATURE_CONFIG.billing : OFF,
};

export const MOBILE_LATEST_VERSIONS: MobileLatestVersions = {
  ios: "1.4.20",
  android: "1.4.20",
};

export const ANDROID_APK_FIRST_VERSION: string | null = "1.4.11";
