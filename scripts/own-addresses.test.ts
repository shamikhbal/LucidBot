import { DOWNLOAD_URL, withOwnAddresses } from "@openbot/contracts/own-addresses";
import { appTranslation } from "@openbot/i18n/app-catalogs";
import { TRANSLATED_LOCALES } from "@openbot/i18n/locale";
import { shownText } from "@openbot/i18n/message";
import { sourceText } from "@openbot/i18n/source";
import { fixedErrorTexts, localizeSourceText } from "@openbot/i18n/source-languages";
import { describe, expect, it, vi } from "vitest";

const UPSTREAM = /(?<![@\w])(?:[\w-]+\.)*openbot\.run|openbot-hub/;

describe("own addresses", () => {
  it("replaces upstream addresses and leaves mail addresses and other hosts", () => {
    expect(withOwnAddresses("Open https://openbot.run/join or openbot.run.")).toBe(
      "Open https://lucidbot.invalid/join or lucidbot.invalid.",
    );
    expect(
      withOwnAddresses("openbot.run/download, github.com/openbot-hub/openbot/releases, github.com/openbot-hub/openbot"),
    ).toBe("lucidbot.invalid/download, lucidbot.invalid/download, github.com/shamikhbal/LucidBot");
    for (const text of ["licenses@openbot.run", "updates.openbot.run", "openbot.run_workflow", "notopenbot.run"]) {
      expect(withOwnAddresses(text)).toBe(text);
    }
  });

  it("names the Signal host for webhooks and the account host for the rest", async () => {
    vi.stubGlobal("__LUCIDBOT_ACCOUNT_ORIGIN__", "https://api.example.com");
    vi.stubGlobal("__LUCIDBOT_SIGNAL_ORIGIN__", "wss://signal.example.com");
    vi.resetModules();
    try {
      const built = await import("@openbot/contracts/own-addresses");
      expect(built.withOwnAddresses("Forward hooks.openbot.run, then open openbot.run/app")).toBe(
        "Forward signal.example.com, then open api.example.com/app",
      );
      const { installServerCommand } = await import("@openbot/contracts/hosted-servers");
      expect(installServerCommand("claim", "Office server")).toBe(
        "{ echo OPENBOT_CLAIM=claim; echo LUCIDBOT_UPDATES_URL=https://api.example.com/_openbot/updates; " +
          "curl -fsSL https://raw.githubusercontent.com/shamikhbal/LucidBot/main/scripts/install-server.sh; } | " +
          "sudo bash -s -- --name 'Office server'",
      );
      const { fetchLatestLinuxRelease } = await import("../src/main/host-release-service");
      const requested: string[] = [];
      const request = async (url: string) => {
        requested.push(url);
        return new Response("version: 1.2.0\nfiles:\n  - url: LucidBot-1.2.0-x86_64.AppImage\n");
      };
      await expect(fetchLatestLinuxRelease("x64", request, new AbortController().signal)).resolves.toEqual({
        version: "1.2.0",
      });
      expect(requested).toEqual(["https://api.example.com/_openbot/updates/latest-linux.yml"]);
    } finally {
      vi.unstubAllGlobals();
      vi.resetModules();
    }
  });

  it("shows no upstream address in an error text, and still finds its translation", () => {
    const english = sourceText("error.update.notInstalledAgain");
    expect(english).toContain(DOWNLOAD_URL.replace("https://", ""));
    for (const locale of TRANSLATED_LOCALES) {
      if (locale !== "en") expect(localizeSourceText(english, locale)).not.toBe(english);
      const shown = [...fixedErrorTexts(locale)];
      for (const message of Object.values(appTranslation(locale) ?? {})) {
        const forms = typeof message === "string" ? [message] : Object.values(message);
        shown.push(...forms.map((form) => shownText(String(form), locale)));
      }
      expect(shown.filter((text) => UPSTREAM.test(text))).toEqual([]);
    }
  });
});
