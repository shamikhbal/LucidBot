import { expect, it } from "vitest";
import { codexPictureAccessNote } from "./agent/developer-instructions";
import { searchSettingLinks } from "./agent/setting-links";
import { BROWSER_TOOL_DEFINITIONS } from "./browser-tools";
import { OPENBOT_TOOL_DEFINITIONS } from "./openbot-tools";

it("gives agents no paid tools", () => {
  const names = [...OPENBOT_TOOL_DEFINITIONS, ...BROWSER_TOOL_DEFINITIONS].map((tool) => tool.name);
  expect(names).toEqual(expect.arrayContaining(["publish_site", "request_takeover"]));
  for (const name of ["list_media_models", "generate_image", "generate_video", "request_near_payment"])
    expect(names).not.toContain(name);
});

it.each(["billing plans", "buy credits", "what are credits", "license", "invite friends referral"])(
  "finds no paid setting for %s",
  (query) => {
    const ids = searchSettingLinks(query).map((match) => String(match.id));
    expect(ids.filter((id) => /^(billing|referral|credits)\./u.test(id))).toEqual([]);
  },
);

it("offers no credits for a picture", () => {
  const note = codexPictureAccessNote(undefined, "free-plan", false);
  expect(note).toContain("paid ChatGPT plan");
  expect(note).not.toMatch(/credits|generate_image/u);
});
