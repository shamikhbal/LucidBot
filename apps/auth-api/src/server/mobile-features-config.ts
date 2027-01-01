import type { MobileFeatureConfig, MobileLatestVersions } from "@openbot/contracts/mobile-features";
import { CREDITS_ON, SUBSCRIPTIONS_ON } from "@openbot/contracts/paid-features";

export const MOBILE_FEATURE_CONFIG: MobileFeatureConfig = {
  cloudServers: {
    ios: { upTo: SUBSCRIPTIONS_ON ? "1.4.20" : "0" },
    android: { upTo: SUBSCRIPTIONS_ON ? "1.4.20" : "0" },
  },
  browser: {
    ios: { upTo: "1.4.20" },
    android: { upTo: "1.4.20" },
  },
  billing: {
    ios: { upTo: CREDITS_ON ? "1.4.20" : "0" },
    android: { upTo: CREDITS_ON ? "1.4.20" : "0" },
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

export const MOBILE_LATEST_VERSIONS: MobileLatestVersions = {
  ios: "1.4.20",
  android: "1.4.20",
};

export const ANDROID_APK_FIRST_VERSION: string | null = "1.4.11";
