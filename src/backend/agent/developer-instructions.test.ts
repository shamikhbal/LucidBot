import { GAME_STUDIO_PROFILE } from "@openbot/contracts/game-studio";
import { type AgentSummary, DEFAULT_AGENT_DEFAULTS } from "@openbot/contracts/ipc";
import { expect, it } from "vitest";
import { developerInstructionParts } from "./developer-instructions";

const agent: AgentSummary = {
  id: "agent-1",
  name: "Tester",
  title: "",
  description: GAME_STUDIO_PROFILE,
  notifications: false,
  provider: "codex",
  model: "gpt-5.5",
  reasoningEffort: "medium",
  threadId: null,
  workspacePath: "/workspace",
  preview: "",
  updatedAt: null,
  avatarSeed: "agent-1",
  avatarHue: null,
  avatarUrl: null,
};

function appStudioInstructions(sharesApps: boolean): string {
  const options = { sharesApps, godotGames: true };
  return developerInstructionParts(agent, "/shared", [], "/automation", DEFAULT_AGENT_DEFAULTS, options).instructions;
}

it("tells App Studio about Share and live rooms only where apps can be shared", () => {
  const shared = appStudioInstructions(true);
  for (const text of ["press Share in App Studio", "openbot.joinRoom", "openbotGodot"]) expect(shared).toContain(text);
  const alone = appStudioInstructions(false);
  expect(alone).not.toMatch(/press Share|Share link|openbot\.joinRoom|openbotGodot/u);
  expect(alone).toMatch(/no Share button/u);
});
