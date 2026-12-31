import type { MobilePlatformLogoVariant } from "@openbot/brand";
import {
  type AppBehaviorPreferenceChange,
  type ApprovalAutomationPreference,
  agentAutoApprovalEnabled,
  type DynamicIslandGeometry,
  type DynamicIslandPreference,
  type ExternalLinkTarget,
  LOCAL_SERVER_ID,
  type McpSignInState,
} from "@openbot/contracts/ipc";
import type { MarketplaceListingLink } from "@openbot/contracts/marketplace-links";
import type { McpInstallRequest, McpInstallServer } from "@openbot/contracts/mcp-install-links";
import type { AppTextKey } from "@openbot/i18n";
import { DEFAULT_GENERAL_SETTINGS, type GeneralSettingsValue } from "@openbot/ui/features/settings/app-settings";
import type { MobileInstallRequest } from "@openbot/ui/features/settings/MobileConnectDialogs";
import type { SpotlightOptions } from "@openbot/ui/spotlight";
import { currentText } from "@openbot/ui/text";
import { createEffect, createSignal, flush, onSettled } from "solid-js";
import { isActionSoundEnabled, readActionSoundTheme, setActionSoundChoice } from "../../action-sounds";
import { actionToast } from "../../action-toast";
import { readShowAgentSteps, setShowAgentSteps, useShowAgentSteps } from "../../agent-steps-preference";
import {
  readCompactMessageActions,
  setCompactMessageActions,
  useCompactMessageActions,
} from "../../compact-message-actions-preference";
import { playSoundChoice, readTaskSound, setTaskSound } from "../../completion-sound";
import { usePlatform } from "../../platform";
import { readRestoreLastWorkspace, writeRestoreLastWorkspace } from "../../restore-workspace-preference";
import { readSendShortcutMode, setSendShortcutMode, useSendShortcutMode } from "../../send-shortcut-preference";
import { createSimpleContext } from "../../simple-context";
import { mcpSignInRecord } from "../servers/mcp-servers";
import { desktopMarketplaceCalls } from "./marketplace-calls";
import { settingsPort } from "./settings-port";
import { createSettingsShortcut } from "./settings-shortcut";
import type { SettingsTab } from "./settings-tabs";

interface AppSettingRowRequest {
  tab: SettingsTab;
  anchor: AppTextKey;
  suggestedBy: SpotlightOptions | undefined;
  nonce: number;
}

function islandSettings(preference: DynamicIslandPreference) {
  return {
    macBookNotch: preference.enabled,
    macBookNotchHaptics: preference.hapticsEnabled,
    macBookNotchIdle: preference.idleVisible,
    macBookNotchAdditionalDisplays: preference.additionalDisplaysEnabled,
    macBookNotchWidthPercent: preference.widthPercent,
    macBookNotchHeightPercent: preference.heightPercent,
    macBookNotchServers: preference.serverVisibility,
    macBookNotchNewServers: preference.newServersVisible,
    macBookNotchPositions: preference.positions,
  } satisfies Partial<GeneralSettingsValue>;
}

function sameExternalLinkTarget(left: ExternalLinkTarget, right: ExternalLinkTarget): boolean {
  return left.kind === right.kind && (left.kind !== "app" || right.kind !== "app" || left.path === right.path);
}

function samePlainValue(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (typeof left !== "object" || typeof right !== "object" || left === null || right === null) return false;
  if (Array.isArray(left) !== Array.isArray(right)) return false;
  const leftEntries = Object.entries(left);
  const rightEntries = new Map(Object.entries(right));
  return (
    leftEntries.length === rightEntries.size &&
    leftEntries.every(([key, value]) => rightEntries.has(key) && samePlainValue(value, rightEntries.get(key)))
  );
}

function showSaveFailure(error: unknown): void {
  const { t, errorMessage } = currentText();
  actionToast.error(errorMessage(error, t("settings.preferences.saveFailed")), {
    id: "settings-preference-save-failed",
    report: { operation: "settings", source: "action", cause_code: "unknown" },
  });
}

type AppBehaviorSetting = Exclude<keyof AppBehaviorPreferenceChange, "keepAwakeOfferAnswered">;

const Settings = createSimpleContext({
  name: "Settings",
  init: () => {
    const platform = usePlatform();
    const [preferencesLoad, setPreferencesLoad] = createSignal<"loading" | "loaded" | "failed">("loading");
    const [skillsMarketplaceOpen, setSkillsMarketplaceOpen] = createSignal(false);
    const [builtInDisplayGeometry, setBuiltInDisplayGeometry] = createSignal<DynamicIslandGeometry | undefined>();
    const [pendingPluginSlug, setPendingPluginSlug] = createSignal<string | null>(null);
    const [pendingPluginConnect, setPendingPluginConnect] = createSignal(false);
    const [pendingMcpSignIn, setPendingMcpSignIn] = createSignal<string | null>(null);
    const [mcpSignIns, storeMcpSignIns] = createSignal<{
      serverId: string;
      states: Readonly<Record<string, McpSignInState>>;
    } | null>(null);
    let mcpSignInsRead = 0;
    function setMcpSignIns(signIns: { serverId: string; states: Readonly<Record<string, McpSignInState>> }): void {
      mcpSignInsRead += 1;
      storeMcpSignIns(signIns);
    }
    function refreshMcpSignIns(serverId: string | undefined): void {
      if (!serverId) return;
      const read = ++mcpSignInsRead;
      void desktopMarketplaceCalls()
        .mcp.listMcpSignIns(serverId)
        .then(mcpSignInRecord, () => null)
        .then((states) => {
          if (read !== mcpSignInsRead) return;
          const known = mcpSignIns();
          storeMcpSignIns({ serverId, states: states ?? (known?.serverId === serverId ? known.states : {}) });
        });
    }
    const [pendingMarketplaceListing, setPendingMarketplaceListing] = createSignal<MarketplaceListingLink | null>(null);
    const [pendingAgentTemplateId, setPendingAgentTemplateId] = createSignal<string | null>(null);
    const [pendingMcpInstallRequest, setPendingMcpInstallRequest] = createSignal<McpInstallRequest | null>(null);
    const [pendingMcpInstallServer, setPendingMcpInstallServer] = createSignal<McpInstallServer | null>(null);
    const [appSettingsOpen, setAppSettingsOpen] = createSignal(false);
    const [appSettingsOpenRequest, setAppSettingsOpenRequest] = createSignal(0);
    const [appSettingsTab, setAppSettingsTab] = createSignal<SettingsTab | undefined>();
    const [notificationFocusRequest, setNotificationFocusRequest] = createSignal<{
      serverId: string;
      nonce: number;
    } | null>(null);
    let notificationFocusNonce = 0;
    const [appSettingRowRequest, setAppSettingRowRequest] = createSignal<AppSettingRowRequest | null>(null);
    let appSettingRowNonce = 0;
    const [mobileInstallRequest, setMobileInstallRequest] = createSignal<MobileInstallRequest | null>(null);
    let mobileInstallNonce = 0;
    createEffect(appSettingsOpen, (open) => {
      if (open) return;
      setNotificationFocusRequest(null);
      setAppSettingRowRequest(null);
      setMobileInstallRequest(null);
    });
    const [hostedServerDeleteRequest, setHostedServerDeleteRequest] = createSignal<{
      serverId: string;
      nonce: number;
    } | null>(null);
    let hostedServerDeleteNonce = 0;
    const [generalSettings, setGeneralSettings] = createSignal<GeneralSettingsValue>(
      {
        ...DEFAULT_GENERAL_SETTINGS,
        taskSound: readTaskSound(),
        sendShortcut: readSendShortcutMode(),
        restoreLastWorkspace: readRestoreLastWorkspace(),
        showAgentSteps: readShowAgentSteps(),
        compactMessageActions: readCompactMessageActions(),
        soundFeedback: isActionSoundEnabled(),
        soundTheme: readActionSoundTheme(),
      },
      { equals: samePlainValue },
    );
    createEffect(useSendShortcutMode(), (sendShortcut) => {
      setGeneralSettings((settings) => ({ ...settings, sendShortcut }));
    });
    const showAgentSteps = useShowAgentSteps();
    createEffect(
      () => showAgentSteps(),
      (show) => {
        setGeneralSettings((current) =>
          current.showAgentSteps === show ? current : { ...current, showAgentSteps: show },
        );
      },
    );
    const compactMessageActions = useCompactMessageActions();
    createEffect(
      () => compactMessageActions(),
      (compact) => {
        setGeneralSettings((current) =>
          current.compactMessageActions === compact ? current : { ...current, compactMessageActions: compact },
        );
      },
    );
    const [approvalAutomation, setApprovalAutomation] = createSignal<ApprovalAutomationPreference>({
      defaultAutoApprove: false,
      autoApproveOverrides: {},
    });
    let appSettingsRestoreTarget: HTMLElement | null = null;
    let autoDownloadUpdatesChanged = false;
    let allowRemoteUpdatesChanged = false;
    let autoInstallUpdatesChanged = false;
    let earlyAccessUpdatesChanged = false;
    let notificationPreferenceChanged = false;
    let busyMessageModeChanged = false;
    let agentDefaultsChanged = false;
    let agentMemoryLimitChanged = false;
    let acceptInitialSessionPreference = true;
    let externalLinkTargetChanged = false;
    const appBehaviorChanged = new Set<AppBehaviorSetting>();

    let dynamicIslandSaveCount = 0;

    function setGeneralField<Key extends keyof GeneralSettingsValue>(key: Key, value: GeneralSettingsValue[Key]) {
      setGeneralSettings((current) => ({ ...current, [key]: value }));
    }

    function updateGeneralSettings(value: GeneralSettingsValue): void {
      const previous = generalSettings();
      function persistField<Key extends keyof GeneralSettingsValue, Response>(
        key: Key,
        request: Promise<Response>,
        read: (response: Response) => GeneralSettingsValue[Key],
      ): void {
        void request
          .then((response) => setGeneralField(key, read(response)))
          .catch((error: unknown) => {
            setGeneralField(key, previous[key]);
            showSaveFailure(error);
          });
      }
      function saveAppBehavior(key: AppBehaviorSetting, change: AppBehaviorPreferenceChange): void {
        if (previous[key] === value[key]) return;
        appBehaviorChanged.add(key);
        persistField(key, settingsPort().setAppBehaviorPreference(change), (preference) => preference[key]);
      }

      setGeneralSettings(value);
      if (previous.taskSound !== value.taskSound) {
        setTaskSound(value.taskSound);
        playSoundChoice(value.taskSound);
      }
      const { sendShortcut, keepRemoteSessions } = value;
      if (sendShortcut !== previous.sendShortcut) setSendShortcutMode(sendShortcut);
      if (previous.showAgentSteps !== value.showAgentSteps) {
        setShowAgentSteps(value.showAgentSteps);
      }
      if (previous.restoreLastWorkspace !== value.restoreLastWorkspace) {
        writeRestoreLastWorkspace(value.restoreLastWorkspace);
      }
      if (previous.compactMessageActions !== value.compactMessageActions) {
        setCompactMessageActions(value.compactMessageActions);
      }
      if (previous.soundFeedback !== value.soundFeedback || previous.soundTheme !== value.soundTheme) {
        setActionSoundChoice(value.soundFeedback ? value.soundTheme : "off");
      }
      if (previous.autoDownloadUpdates !== value.autoDownloadUpdates) {
        autoDownloadUpdatesChanged = true;
        persistField(
          "autoDownloadUpdates",
          settingsPort().update.setPreference({ autoDownload: value.autoDownloadUpdates }),
          (preference) => preference.autoDownload,
        );
      }
      if (previous.allowRemoteUpdates !== value.allowRemoteUpdates) {
        allowRemoteUpdatesChanged = true;
        persistField(
          "allowRemoteUpdates",
          settingsPort().update.setPreference({ allowRemoteUpdates: value.allowRemoteUpdates }),
          (preference) => preference.allowRemoteUpdates,
        );
      }
      if (previous.autoInstallUpdates !== value.autoInstallUpdates) {
        autoInstallUpdatesChanged = true;
        persistField(
          "autoInstallUpdates",
          settingsPort().update.setPreference({ autoInstall: value.autoInstallUpdates }),
          (preference) => preference.autoInstall,
        );
      }
      if (previous.earlyAccessUpdates !== value.earlyAccessUpdates) {
        earlyAccessUpdatesChanged = true;
        persistField(
          "earlyAccessUpdates",
          settingsPort().update.setPreference({ earlyAccess: value.earlyAccessUpdates }),
          (preference) => preference.earlyAccess,
        );
      }
      if (
        previous.desktopNotifications !== value.desktopNotifications ||
        previous.notificationPreview !== value.notificationPreview
      ) {
        notificationPreferenceChanged = true;
        const saved = settingsPort().notifications.setPreference({
          desktopNotifications: value.desktopNotifications,
          messagePreview: value.notificationPreview,
        });
        if (previous.desktopNotifications !== value.desktopNotifications)
          persistField("desktopNotifications", saved, (preference) => preference.desktopNotifications);
        if (previous.notificationPreview !== value.notificationPreview)
          persistField("notificationPreview", saved, (preference) => preference.messagePreview);
      }
      if (value.launchAtLogin !== null) saveAppBehavior("launchAtLogin", { launchAtLogin: value.launchAtLogin });
      if (value.keepRunningInBackground !== null)
        saveAppBehavior("keepRunningInBackground", { keepRunningInBackground: value.keepRunningInBackground });
      if (value.showInDock !== null) saveAppBehavior("showInDock", { showInDock: value.showInDock });
      if (value.keepAwake !== null) saveAppBehavior("keepAwake", { keepAwake: value.keepAwake });
      if (value.keepAwakeOnBattery !== null)
        saveAppBehavior("keepAwakeOnBattery", { keepAwakeOnBattery: value.keepAwakeOnBattery });
      if (value.quitGuard !== null) saveAppBehavior("quitGuard", { quitGuard: value.quitGuard });
      if (value.useGpu !== null) saveAppBehavior("useGpu", { useGpu: value.useGpu });
      if (!sameExternalLinkTarget(previous.externalLinkTarget, value.externalLinkTarget)) {
        externalLinkTargetChanged = true;
        persistField(
          "externalLinkTarget",
          settingsPort().setExternalLinkPreference({ target: value.externalLinkTarget }),
          (preference) => preference.target,
        );
      }
      if (keepRemoteSessions !== previous.keepRemoteSessions) {
        acceptInitialSessionPreference = false;
        const saved = settingsPort().setRemoteSessionReusePreference({ keepBetweenRuns: keepRemoteSessions });
        persistField("keepRemoteSessions", saved, ({ keepBetweenRuns }) => keepBetweenRuns);
      }
      if (
        previous.macBookNotch !== value.macBookNotch ||
        previous.macBookNotchHaptics !== value.macBookNotchHaptics ||
        previous.macBookNotchIdle !== value.macBookNotchIdle ||
        previous.macBookNotchAdditionalDisplays !== value.macBookNotchAdditionalDisplays ||
        previous.macBookNotchWidthPercent !== value.macBookNotchWidthPercent ||
        previous.macBookNotchHeightPercent !== value.macBookNotchHeightPercent ||
        previous.macBookNotchServers !== value.macBookNotchServers ||
        previous.macBookNotchNewServers !== value.macBookNotchNewServers ||
        !samePlainValue(previous.macBookNotchPositions, value.macBookNotchPositions)
      ) {
        const save = ++dynamicIslandSaveCount;
        void settingsPort()
          .dynamicIsland.setPreference({
            enabled: value.macBookNotch,
            hapticsEnabled: value.macBookNotchHaptics,
            idleVisible: value.macBookNotchIdle,
            additionalDisplaysEnabled: value.macBookNotchAdditionalDisplays,
            widthPercent: value.macBookNotchWidthPercent,
            heightPercent: value.macBookNotchHeightPercent,
            serverVisibility: value.macBookNotchServers,
            newServersVisible: value.macBookNotchNewServers,
            positions: value.macBookNotchPositions,
          })
          .then((preference) => {
            if (save !== dynamicIslandSaveCount) return;
            setGeneralSettings((current) => ({
              ...current,
              ...islandSettings(preference),
            }));
          })
          .catch((error: unknown) => {
            if (save !== dynamicIslandSaveCount) return;
            showSaveFailure(error);
            setGeneralSettings((current) => ({
              ...current,
              macBookNotch: previous.macBookNotch,
              macBookNotchHaptics: previous.macBookNotchHaptics,
              macBookNotchIdle: previous.macBookNotchIdle,
              macBookNotchAdditionalDisplays: previous.macBookNotchAdditionalDisplays,
              macBookNotchWidthPercent: previous.macBookNotchWidthPercent,
              macBookNotchHeightPercent: previous.macBookNotchHeightPercent,
              macBookNotchServers: previous.macBookNotchServers,
              macBookNotchNewServers: previous.macBookNotchNewServers,
              macBookNotchPositions: previous.macBookNotchPositions,
            }));
          });
      }
    }

    function agentAutoApproves(agentId: string): boolean {
      return agentAutoApprovalEnabled(approvalAutomation(), agentId);
    }

    function openAppSettings(trigger?: HTMLElement | null, tab?: SettingsTab): void {
      const target = trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
      appSettingsRestoreTarget = target;
      setAppSettingsTab(tab);
      setAppSettingsOpen(true);
      setAppSettingsOpenRequest((count) => count + 1);
    }

    createSettingsShortcut(openAppSettings);

    function openNotificationLevels(serverId?: string, trigger?: HTMLElement | null): void {
      if (serverId) setNotificationFocusRequest({ serverId, nonce: ++notificationFocusNonce });
      setAppSettingsTab(undefined);
      flush();
      openAppSettings(trigger, "notifications");
    }

    function openMarketplaceApp(request: { appId: string; connect: boolean }): void {
      setPendingPluginConnect(request.connect);
      setPendingPluginSlug(request.appId);
      setSkillsMarketplaceOpen(true);
    }

    function openAppSettingRow(tab: SettingsTab, anchor: AppTextKey, suggestedBy?: SpotlightOptions): void {
      setAppSettingRowRequest({ tab, anchor, suggestedBy, nonce: ++appSettingRowNonce });
      setAppSettingsTab(undefined);
      flush();
      openAppSettings(undefined, tab);
    }

    function openHostedServerDelete(serverId: string, trigger?: HTMLElement | null): void {
      setHostedServerDeleteRequest({ serverId, nonce: ++hostedServerDeleteNonce });
      openAppSettings(trigger, "hosted-servers");
    }

    function openMobileInstall(platform: MobilePlatformLogoVariant, trigger?: HTMLElement | null): void {
      setMobileInstallRequest({ platform, nonce: ++mobileInstallNonce });
      openAppSettings(trigger, "mobile-connect");
    }

    function clearMobileInstallRequest(): void {
      setMobileInstallRequest(null);
    }

    onSettled(() => {
      const unsubscribe = settingsPort().onOpenSettings(() => openAppSettings());
      const unsubscribeUpdateSettings = settingsPort().onOpenUpdateSettings(() =>
        openAppSettings(undefined, "updates"),
      );
      const unsubscribeApprovals = settingsPort().onApprovalAutomation(setApprovalAutomation);
      const unsubscribeMemoryLimit = settingsPort().onAgentMemoryLimitPreference(({ limit }) => {
        agentMemoryLimitChanged = true;
        setGeneralSettings((current) => ({ ...current, agentMemoryLimit: limit }));
      });
      const unsubscribeUpdates = settingsPort().update.onPreference((preference) => {
        autoDownloadUpdatesChanged = true;
        autoInstallUpdatesChanged = true;
        earlyAccessUpdatesChanged = true;
        setGeneralSettings((current) => ({
          ...current,
          autoDownloadUpdates: preference.autoDownload,
          autoInstallUpdates: preference.autoInstall,
          earlyAccessUpdates: preference.earlyAccess,
        }));
      });
      const unsubscribeIsland = settingsPort().dynamicIsland.onPreference((preference) => {
        ++dynamicIslandSaveCount;
        setGeneralSettings((current) => ({
          ...current,
          ...islandSettings(preference),
        }));
      });
      let agentDefaultsRead: Promise<void> | null = null;
      let agentDefaultsReadAgain = false;
      const readAgentDefaults = (): void => {
        if (agentDefaultsRead) {
          agentDefaultsReadAgain = true;
          return;
        }
        agentDefaultsRead = Promise.all([
          settingsPort()
            .getAgentDefaults()
            .then((defaults) => {
              agentDefaultsChanged = true;
              setGeneralSettings((current) => ({ ...current, agentDefaults: defaults }));
            }),
          settingsPort()
            .getBusyMessageModePreference()
            .then((preference) => {
              busyMessageModeChanged = true;
              setGeneralSettings((current) => ({ ...current, busyMessageMode: preference.mode }));
            }),
        ])
          .then(
            () => undefined,
            () => undefined,
          )
          .finally(() => {
            agentDefaultsRead = null;
            if (!agentDefaultsReadAgain) return;
            agentDefaultsReadAgain = false;
            readAgentDefaults();
          });
      };
      const unsubscribeAgentDefaults = settingsPort().agent.onScopedEvent(({ serverId, event }) => {
        if (serverId === LOCAL_SERVER_ID && event.type === "agents-changed") readAgentDefaults();
      });
      const unsubscribeLinkFallback = settingsPort().onExternalLinkFallback(({ name }) => {
        const { t } = currentText();
        actionToast.warning(t("settings.externalLinks.fallback.title", { name }), {
          id: "external-link-fallback",
          description: t("settings.externalLinks.fallback.description"),
        });
      });
      return () => {
        unsubscribeLinkFallback();
        unsubscribe();
        unsubscribeUpdateSettings();
        unsubscribeApprovals();
        unsubscribeMemoryLimit();
        unsubscribeUpdates();
        unsubscribeIsland();
        unsubscribeAgentDefaults();
      };
    });

    function loadPreferences(): void {
      setPreferencesLoad("loading");
      void Promise.allSettled([
        settingsPort()
          .update.getPreference()
          .then((preference) => {
            setGeneralSettings((current) => ({
              ...current,
              autoDownloadUpdates: autoDownloadUpdatesChanged ? current.autoDownloadUpdates : preference.autoDownload,
              allowRemoteUpdates: allowRemoteUpdatesChanged
                ? current.allowRemoteUpdates
                : preference.allowRemoteUpdates,
              autoInstallUpdates: autoInstallUpdatesChanged ? current.autoInstallUpdates : preference.autoInstall,
              earlyAccessUpdates: earlyAccessUpdatesChanged ? current.earlyAccessUpdates : preference.earlyAccess,
            }));
          }),
        settingsPort()
          .getBusyMessageModePreference()
          .then((preference) => {
            if (busyMessageModeChanged) return;
            setGeneralSettings((current) => ({ ...current, busyMessageMode: preference.mode }));
          }),
        settingsPort()
          .getAgentDefaults()
          .then((defaults) => {
            if (agentDefaultsChanged) return;
            setGeneralSettings((current) => ({ ...current, agentDefaults: defaults }));
          }),
        settingsPort()
          .getAgentMemoryLimitPreference()
          .then((preference) => {
            if (agentMemoryLimitChanged) return;
            setGeneralSettings((current) => ({ ...current, agentMemoryLimit: preference.limit }));
          }),
        settingsPort()
          .getAppBehaviorPreference()
          .then((preference) => {
            setGeneralSettings((current) => ({
              ...current,
              launchAtLogin: appBehaviorChanged.has("launchAtLogin") ? current.launchAtLogin : preference.launchAtLogin,
              keepRunningInBackground: appBehaviorChanged.has("keepRunningInBackground")
                ? current.keepRunningInBackground
                : preference.keepRunningInBackground,
              showInDock: appBehaviorChanged.has("showInDock") ? current.showInDock : preference.showInDock,
              keepAwake: appBehaviorChanged.has("keepAwake") ? current.keepAwake : preference.keepAwake,
              keepAwakeOnBattery: appBehaviorChanged.has("keepAwakeOnBattery")
                ? current.keepAwakeOnBattery
                : preference.keepAwakeOnBattery,
              quitGuard: appBehaviorChanged.has("quitGuard") ? current.quitGuard : preference.quitGuard,
              useGpu: appBehaviorChanged.has("useGpu") ? current.useGpu : preference.useGpu,
              useGpuAtStart: preference.useGpuAtStart,
            }));
          }),
        settingsPort()
          .getExternalLinkPreference()
          .then((preference) => {
            if (externalLinkTargetChanged) return;
            setGeneralSettings((current) => ({ ...current, externalLinkTarget: preference.target }));
          }),
        settingsPort()
          .getRemoteSessionReusePreference()
          .then((preference) => {
            if (!acceptInitialSessionPreference) return;
            setGeneralField("keepRemoteSessions", preference.keepBetweenRuns);
          }),
        settingsPort()
          .notifications.getPreference()
          .then((preference) => {
            if (notificationPreferenceChanged) return;
            setGeneralSettings((current) => ({
              ...current,
              desktopNotifications: preference.desktopNotifications,
              notificationPreview: preference.messagePreview,
            }));
          }),
        platform.secondaryWindow
          ? Promise.resolve()
          : settingsPort()
              .dynamicIsland.getPreference()
              .then((preference) =>
                setGeneralSettings((current) => ({
                  ...current,
                  ...islandSettings(preference),
                })),
              ),
      ]).then((results) => {
        setPreferencesLoad(results.some((result) => result.status === "rejected") ? "failed" : "loaded");
      });
    }

    onSettled(() => {
      loadPreferences();
      void settingsPort()
        .getApprovalAutomation()
        .then(setApprovalAutomation)
        .catch(() => undefined);
    });

    createEffect(
      () => appSettingsOpen() && !platform.secondaryWindow,
      (load) => {
        if (!load) return;
        void settingsPort()
          .dynamicIsland.getBuiltInDisplayGeometry()
          .then((geometry) => setBuiltInDisplayGeometry(geometry))
          .catch(() => undefined);
      },
    );

    async function turnOnKeepAwake(): Promise<boolean> {
      appBehaviorChanged.add("keepAwake");
      try {
        const preference = await settingsPort().setAppBehaviorPreference({ keepAwake: true });
        setGeneralField("keepAwake", preference.keepAwake);
        return preference.keepAwake === true;
      } catch (error) {
        showSaveFailure(error);
        return false;
      }
    }

    const sendTestNotification = () => settingsPort().notifications.test();
    const openNotificationSettings = () => settingsPort().notifications.openSettings();

    return {
      preferencesLoadFailed: () => preferencesLoad() === "failed",
      reloadPreferences: loadPreferences,
      generalSettings,
      builtInDisplayGeometry,
      updateGeneralSettings,
      turnOnKeepAwake,
      sendTestNotification,
      openNotificationSettings,
      agentAutoApproves,
      appSettingsOpen,
      setAppSettingsOpen,
      appSettingsOpenRequest,
      appSettingsRestoreTarget: () => appSettingsRestoreTarget,
      appSettingsTab,
      openAppSettings,
      notificationFocusRequest,
      openNotificationLevels,
      appSettingRowRequest,
      openAppSettingRow,
      openMarketplaceApp,
      hostedServerDeleteRequest,
      openHostedServerDelete,
      mobileInstallRequest,
      openMobileInstall,
      clearMobileInstallRequest,
      skillsMarketplaceOpen,
      setSkillsMarketplaceOpen,
      pendingPluginSlug,
      setPendingPluginSlug,
      pendingPluginConnect,
      setPendingPluginConnect,
      pendingMcpSignIn,
      setPendingMcpSignIn,
      mcpSignIns,
      setMcpSignIns,
      refreshMcpSignIns,
      pendingMarketplaceListing,
      setPendingMarketplaceListing,
      pendingAgentTemplateId,
      setPendingAgentTemplateId,
      pendingMcpInstallRequest,
      setPendingMcpInstallRequest,
      pendingMcpInstallServer,
      setPendingMcpInstallServer,
    };
  },
});

export const SettingsProvider = Settings.provider;
export const useSettings = Settings.use;
