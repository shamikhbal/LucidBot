import { OPENBOT_CONTROL_PLANE_ORIGIN } from "./invite-links";

declare const __LUCIDBOT_SIGNAL_ORIGIN__: string | null | undefined;

export const PROJECT_URL = "https://github.com/shamikhbal/LucidBot";
export const PROJECT_FILES_URL = "https://raw.githubusercontent.com/shamikhbal/LucidBot/main";
export const CHANGELOG_URL = `${PROJECT_URL}/commits/main`;
export const DOWNLOAD_URL = `${OPENBOT_CONTROL_PLANE_ORIGIN}/download`;
export const UPDATES_URL = `${OPENBOT_CONTROL_PLANE_ORIGIN}/_openbot/updates`;
export const GUIDES_URL = `${PROJECT_URL}/tree/main/docs`;
export const PRIVACY_URL = `${PROJECT_URL}/blob/main/PRIVACY.md`;

export const BUILT_IN_SIGNAL_ORIGIN =
  typeof __LUCIDBOT_SIGNAL_ORIGIN__ === "string" ? __LUCIDBOT_SIGNAL_ORIGIN__ : null;

const ACCOUNT_HOST = new URL(OPENBOT_CONTROL_PLANE_ORIGIN).host;
const SIGNAL_HOST = BUILT_IN_SIGNAL_ORIGIN ? new URL(BUILT_IN_SIGNAL_ORIGIN).host : ACCOUNT_HOST;

export const WEB_APP_ADDRESS = `${ACCOUNT_HOST}/app`;

const UPSTREAM_ADDRESS =
  /(^|[^@.\w-]|[^@.\w]-)(hooks\.openbot\.run|openbot\.run\/download|openbot\.run|github\.com\/openbot-hub\/openbot\/releases|github\.com\/openbot-hub\/openbot)(?![\w-])/g;

const OWN_ADDRESSES: ReadonlyMap<string, string> = new Map([
  ["hooks.openbot.run", SIGNAL_HOST],
  ["openbot.run/download", DOWNLOAD_URL.replace("https://", "")],
  ["openbot.run", ACCOUNT_HOST],
  ["github.com/openbot-hub/openbot/releases", DOWNLOAD_URL.replace("https://", "")],
  ["github.com/openbot-hub/openbot", PROJECT_URL.replace("https://", "")],
]);

export function withOwnAddresses(text: string): string {
  return text.replace(
    UPSTREAM_ADDRESS,
    (_match, before: string, address: string) => `${before}${OWN_ADDRESSES.get(address) ?? address}`,
  );
}
