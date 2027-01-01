import { expect, it } from "vitest";
import { MANAGED_SKILL_SLUGS, managedSkillsAt } from "./managed-skill-service";

it("leaves out the site hosting skill when the app hosts no sites", () => {
  expect(managedSkillsAt("/skills")).toHaveLength(MANAGED_SKILL_SLUGS.size);
  expect(managedSkillsAt("/skills", false)).toHaveLength(MANAGED_SKILL_SLUGS.size - 1);
});
