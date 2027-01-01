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
  return developerInstructionParts(agent, "/shared", [], "/automation", DEFAULT_AGENT_DEFAULTS, { sharesApps })
    .instructions;
}

it("tells App Studio about Share and live rooms only where apps can be shared", () => {
  expect(appStudioInstructions(true)).toMatch(/press Share in App Studio/u);
  expect(appStudioInstructions(true)).toMatch(/openbot\.joinRoom/u);
  expect(appStudioInstructions(false)).not.toMatch(/press Share|Share link|openbot\.joinRoom/u);
  expect(appStudioInstructions(false)).toMatch(/no Share button/u);
});
