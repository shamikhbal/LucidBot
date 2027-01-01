import { expect, it } from "vitest";
import { navItems, settingsTabShown } from "./settings-tabs";

it("shows no billing or referral tab", () => {
  const shown = navItems
    .map((item) => item.value)
    .filter((tab) => settingsTabShown(tab, { platform: "darwin", chatWindow: false }));
  expect(shown).toContain("profile");
  expect(shown).not.toContain("billing");
  expect(shown).not.toContain("referral");
});
