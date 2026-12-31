import type { OpenBotDesktopApi } from "@openbot/contracts/ipc";

export interface SettingsPort {
  getAgentDefaults: OpenBotDesktopApi["getAgentDefaults"];
  getAgentMemoryLimitPreference: OpenBotDesktopApi["getAgentMemoryLimitPreference"];
  getAppInfo: OpenBotDesktopApi["getAppInfo"];
  getAppBehaviorPreference: OpenBotDesktopApi["getAppBehaviorPreference"];
  getApprovalAutomation: OpenBotDesktopApi["getApprovalAutomation"];
  getBusyMessageModePreference: OpenBotDesktopApi["getBusyMessageModePreference"];
  getExternalLinkPreference: OpenBotDesktopApi["getExternalLinkPreference"];
  listExternalLinkBrowsers: OpenBotDesktopApi["listExternalLinkBrowsers"];
  chooseExternalLinkApp: OpenBotDesktopApi["chooseExternalLinkApp"];
  onExternalLinkFallback: OpenBotDesktopApi["onExternalLinkFallback"];
  getRemoteNetworkRoute: OpenBotDesktopApi["getRemoteNetworkRoute"];
  getRemoteSessionReusePreference: OpenBotDesktopApi["getRemoteSessionReusePreference"];
  onAgentMemoryLimitPreference: OpenBotDesktopApi["onAgentMemoryLimitPreference"];
  onApprovalAutomation: OpenBotDesktopApi["onApprovalAutomation"];
  onOpenSettings: OpenBotDesktopApi["onOpenSettings"];
  onOpenUpdateSettings: OpenBotDesktopApi["onOpenUpdateSettings"];
  setAppBehaviorPreference: OpenBotDesktopApi["setAppBehaviorPreference"];
  setExternalLinkPreference: OpenBotDesktopApi["setExternalLinkPreference"];
  setRemoteNetworkRoute: OpenBotDesktopApi["setRemoteNetworkRoute"];
  setRemoteSessionReusePreference: OpenBotDesktopApi["setRemoteSessionReusePreference"];
  agent: Pick<
    OpenBotDesktopApi["agent"],
    | "listAgents"
    | "listChannels"
    | "updateAgent"
    | "listAgentNotificationLevels"
    | "setAgentNotificationLevel"
    | "getNotificationRules"
    | "setNotificationDefaults"
    | "setNotificationException"
    | "removeNotificationException"
    | "onScopedEvent"
    | "onSyncChanged"
  >;
  dynamicIsland: Pick<
    OpenBotDesktopApi["dynamicIsland"],
    "getBuiltInDisplayGeometry" | "getPreference" | "onPreference" | "setPreference" | "setXWayland"
  >;
  notifications: Pick<OpenBotDesktopApi["notifications"], "getPreference" | "openSettings" | "setPreference" | "test">;
  update: Pick<OpenBotDesktopApi["update"], "getPreference" | "getStatus" | "onPreference" | "setPreference">;
}

export function settingsPort(): SettingsPort {
  return window.openbot;
}
