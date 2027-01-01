const { existsSync } = require("node:fs");
const { join } = require("node:path");
const locales = require("./plugins/native-names.json");

// Android notifications come through Firebase Cloud Messaging, which needs the Firebase file of the
// app. The file is optional, so the app builds before the Firebase project exists, and such a build
// gets no notifications on Android. The file has public identifiers only; the account service has the
// key that sends.
const GOOGLE_SERVICES_FILE = "./google-services.json";
const UPDATE_CERTIFICATE = "./certs/certificate.pem";
const accountOrigin = process.env.EXPO_PUBLIC_LUCIDBOT_ACCOUNT_ORIGIN;

/** @param {{ config: import('expo/config').ExpoConfig }} context */
module.exports = ({ config }) => ({
  ...config,
  locales,
  updates:
    accountOrigin && existsSync(join(__dirname, UPDATE_CERTIFICATE))
      ? {
          url: new URL("/_openbot/phone-updates/manifest", accountOrigin).href,
          codeSigningCertificate: UPDATE_CERTIFICATE,
          codeSigningMetadata: { keyid: "main", alg: "rsa-v1_5-sha256" },
        }
      : { enabled: false },
  ...(accountOrigin
    ? { ios: { ...config.ios, associatedDomains: [`applinks:${new URL(accountOrigin).hostname}`] } }
    : {}),
  ...(existsSync(join(__dirname, GOOGLE_SERVICES_FILE))
    ? { android: { ...config.android, googleServicesFile: GOOGLE_SERVICES_FILE } }
    : {}),
});
