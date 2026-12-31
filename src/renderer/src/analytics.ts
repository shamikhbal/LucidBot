import type { BillingCurrency, BillingInterval, BillingPlanId } from "@openbot/contracts/billing";
import type { HostedServerEntryPoint } from "@openbot/contracts/hosted-servers";
import type {
  AgentModelId,
  AgentProviderId,
  AgentReasoningEffort,
  GlideInput,
  ServerConnectionState,
  SpeechVoice,
  WisperIdleBehavior,
  WisperMode,
  WisperOverlayStyle,
  WorkflowNodeKind,
} from "@openbot/contracts/ipc";
import type { StudioExploreCategory } from "@openbot/contracts/studio-explore";
import type { PageRailOpenSource, PageRailPinnablePage } from "@openbot/ui/features/window/rail-pages";
import type { GoalId, OnboardingFocus } from "./features/onboarding/first-run-profile";

type ServerKind = "local" | "remote" | "unknown";
type AnalyticsResult = "succeeded" | "failed";
type AnalyticsOutcome = AnalyticsResult | "cancelled";
type TranscriptionKind = "local" | "cloud" | "server";

interface AgentAnalyticsProperties {
  provider: AgentProviderId;
  model: AgentModelId;
  reasoning_effort: AgentReasoningEffort;
  server_kind: ServerKind;
}

const CREDITS_CARD_ACTIONS = [
  "buy",
  "own",
  "enable",
  "continue",
  "skip",
  "mute",
  "unmute",
  "allow",
  "set_default",
] as const;
type CreditsCardAnalyticsAction = (typeof CREDITS_CARD_ACTIONS)[number];

const WORKFLOW_ACTIONS = [
  "create",
  "rename",
  "delete",
  "run",
  "run_step",
  "stop_step",
  "stop_run",
  "retry_step",
  "approve",
  "reject",
  "restore_version",
  "rotate_webhook_secret",
] as const;
export type WorkflowAnalyticsAction = (typeof WORKFLOW_ACTIONS)[number];

const TEAM_ACTIONS = [
  "server_selected",
  "server_joined",
  "server_left",
  "server_removed",
  "identity_saved",
  "published",
  "unpublished",
  "invite_created",
  "member_updated",
  "member_removed",
  "invite_revoked",
  "mcp_server_saved",
  "mcp_server_removed",
  "mcp_server_toggled",
  "mcp_server_tested",
  "invite_link_copied",
  "invite_qr_shown",
] as const;

const PROVIDER_ACTIONS = [
  "connect_started",
  "connect_completed",
  "refresh",
  "download_started",
  "download_completed",
  "download_cancelled",
  "cli_update_started",
  "cli_update_completed",
  "sign_in_cancelled",
  "api_key_saved",
  "custom_provider_saved",
  "custom_provider_removed",
] as const;

const HOSTED_SERVER_PLANS_ACTIONS = [
  "viewed",
  "currency_changed",
  "interval_changed",
  "plan_selected",
  "create_failed",
  "payment_open_failed",
  "retried",
  "closed",
  "join_opened",
] as const;

const LICENSE_ACTIONS = [
  "reminder_shown",
  "reminder_dismissed",
  "buy_dismissed",
  "checkout_clicked",
  "buy_opened",
  "checkout_opened",
  "users_change_requested",
  "plan_change_requested",
  "seat_assigned",
  "seat_removed",
  "seat_role_changed",
  "organization_renamed",
  "cancel_requested",
  "cancel_kept",
  "renewal_resumed",
  "over_limit_shown",
] as const;

const HELP_DESTINATIONS = [
  "discord",
  "feedback",
  "report-problem",
  "guides",
  "changelog",
  "credits-explainer",
  "credit-prices",
] as const;

const GLIDE_SETTINGS_KEYS = [
  "model",
  "fast_mode",
  "input",
  "screen",
  "reply_size",
  "reply_color",
  "speak_replies",
  "shortcut",
  "talk_key",
  "microphone_permission",
] as const;

const WISPER_SETTINGS_KEYS = [
  "enabled",
  "talk_key",
  "mode",
  "microphone",
  "keep_mic_warm",
  "overlay_style",
  "idle_behavior",
  "done_hold_ms",
  "press_enter",
  "keep_in_clipboard",
  "microphone_permission",
  "model",
  "language",
  "preferred_languages",
] as const;

const TALK_KEY_KINDS = ["fn", "modifier_chord", "key", "reset"] as const;
export type TalkKeyAnalyticsKind = (typeof TALK_KEY_KINDS)[number];

const GAME_STUDIO_ACTIONS = [
  "create",
  "copy",
  "first_app",
  "play",
  "restore_version",
  "share",
  "stop_share",
  "save_app",
  "delete",
  "explore_open",
  "explore_play",
  "explore_remix",
  "explore_publish",
  "explore_unpublish",
] as const;
const GAME_STUDIO_PROBLEMS = [
  "broken",
  "busy",
  "changed",
  "closed",
  "copied",
  "cover",
  "credits",
  "description",
  "empty",
  "engine",
  "failed",
  "large",
  "limit",
  "offline",
  "secret",
  "sign_in",
  "space",
] as const;

const FIRST_MORNING_ACTIONS = [
  "eligible",
  "offered",
  "accepted",
  "declined",
  "changed_time",
  "changed_weekly",
  "keep_awake",
  "phone",
  "undone",
  "run_finished",
  "opened",
] as const;
const FIRST_MORNING_GROUPS = ["treatment", "control"] as const;

interface DesktopAnalyticsEvents {
  desktop_app_opened: { setup_completed: boolean; signed_in: boolean };
  app_updated: { from_version: string; to_version: string; trigger?: "automatic" | "user" };
  account_sign_in_started: { result: "code_sent" | "company_sign_in" | "failed"; failure_code?: string };
  account_sign_in_completed: { result: AnalyticsResult; failure_code?: string };
  account_sign_out: { result: AnalyticsResult; failure_code?: string };
  onboarding_completed: { preferred_provider: AgentProviderId; path?: OnboardingPath; skipped?: boolean };
  onboarding_answers: {
    goals: readonly GoalId[];
    goal_count: number;
    goal_typed: boolean;
    weekly: OnboardingWeeklyChoice;
    weekly_focus?: OnboardingFocus;
    agent_count: number;
    resumed: boolean;
  };
  onboarding_step: { step: OnboardingStep; action: "viewed" | "next" | "back" | "skipped"; path?: OnboardingPath };
  agent_action:
    | ({ action: "create" } & Partial<AgentAnalyticsProperties> & {
          in_setup?: boolean;
          result: AnalyticsResult;
          failure_code?: string;
        })
    | (Partial<AgentAnalyticsProperties> & {
        action: "update";
        changed_fields: string[];
        result: AnalyticsResult;
        failure_code?: string;
      })
    | (Partial<AgentAnalyticsProperties> & {
        action: "delete" | "duplicate" | "branch";
        result: AnalyticsResult;
        failure_code?: string;
      });
  message_send: Partial<AgentAnalyticsProperties> & {
    channel: "agent" | "direct";
    attachment_count: number;
    attachment_kinds?: AttachmentKind[];
    is_reply: boolean;
    result: AnalyticsResult;
    delivery_count?: number;
    failure_code?: string;
  };
  agent_input_action: {
    kind: "prompt" | "approval";
    decision: "answered" | "accept" | "decline";
    result: AnalyticsResult;
    failure_code?: string;
  };
  queue_action: {
    action: "cancel" | "steer" | "send_now" | "edit" | "reorder" | "interrupt";
    result: AnalyticsResult;
    failure_code?: string;
  };
  credits_card_action: {
    card: "hold" | "approval";
    action: CreditsCardAnalyticsAction;
    server_kind: "local" | "remote" | "unknown";
    media_kind?: "image" | "video";
    still_short?: boolean;
    result: AnalyticsResult;
    failure_code?: string;
  };
  routine_action: {
    action: "create" | "update" | "delete" | "test";
    trigger_type: string;
    duration_ms: number;
    result: AnalyticsResult;
    failure_code?: string;
  };
  workflow_action: {
    action: WorkflowAnalyticsAction;
    node_kind?: WorkflowNodeKind;
    duration_ms: number;
    result: AnalyticsResult;
    failure_code?: string;
  };
  game_studio_action: {
    action: (typeof GAME_STUDIO_ACTIONS)[number];
    server_kind: ServerKind;
    result: AnalyticsResult;
    problem?: (typeof GAME_STUDIO_PROBLEMS)[number] | undefined;
    category?: StudioExploreCategory;
    duration_ms?: number;
  };
  first_morning_action: {
    action: (typeof FIRST_MORNING_ACTIONS)[number];
    group: (typeof FIRST_MORNING_GROUPS)[number];
    server_kind: ServerKind;
    result: AnalyticsResult;
  };
  server_opened: {
    server_kind: ServerKind;
    connection_state: ServerConnectionState;
    result: Exclude<AnalyticsOutcome, "failed">;
    duration_ms: number;
    saved_ms?: number;
  };
  team_action: {
    action: (typeof TEAM_ACTIONS)[number];
    result: AnalyticsResult;
    server_kind?: ServerKind;
    role?: "admin" | "member";
    email_bound?: boolean;
    entry_point?: "in_app" | "invite_deep_link";
    failure_code?: string;
  };
  browser_action: {
    action: "open" | "activate" | "reload" | "close";
    result: AnalyticsResult;
    failure_code?: string;
  };
  search_action: {
    scope: "global" | "agent";
    result: AnalyticsResult;
    result_count?: number;
    failure_code?: string;
  };
  remote_desktop_action: {
    action: "connect" | "disconnect" | "disconnect_unseen" | "select_display";
    result: AnalyticsResult;
    transport?: "unknown" | "p2p" | "relay";
    failure_code?: string;
  };
  update_action: {
    action: "check" | "download" | "install" | "automatic_install";
    result: AnalyticsResult;
    phase?: string;
    failure_code?: string;
  };
  marketplace_action: {
    entity: "skill" | "agent" | "plugin";
    action: "view" | "install" | "update" | "uninstall" | "publish" | "enable" | "disable";
    result: AnalyticsResult;
    failure_code?: string;
    listing_slug?: string;
  };
  memory_action: {
    action: "create" | "update" | "delete" | "clear";
    result: AnalyticsResult;
    failure_code?: string;
  };
  provider_action: {
    provider?: AgentProviderId;
    action: (typeof PROVIDER_ACTIONS)[number];
    result: AnalyticsOutcome;
    method?: "browser" | "code" | "api_key";
    failure_code?: string;
  };
  voice_transcription: {
    result: AnalyticsResult;
    audio_duration_seconds: number;
    duration_ms: number;
    failure_code?: string;
  };
  voice_conversation_action: {
    action: "start" | "end" | "interrupt" | "mute" | "unmute";
    server_kind: ServerKind;
    result: AnalyticsResult;
    trigger?: "button" | "voice";
    transcription?: TranscriptionKind;
    duration_ms?: number;
    turn_count?: number;
    failure_code?: string;
  };
  voice_turn: {
    server_kind: ServerKind;
    transcription: TranscriptionKind;
    result: AnalyticsResult;
    audio_duration_seconds: number;
    duration_ms?: number;
    recording_kept?: boolean;
    failure_code?: string;
  };
  speech_reply: {
    trigger: "voice_conversation" | "progress_update" | "dictation" | "read_aloud";
    result: AnalyticsResult;
    completed?: boolean;
    first_audio_ms?: number;
    audio_duration_seconds?: number;
    failure_code?: string;
  };
  speech_model_action: {
    action: "download";
    entry_point: "settings" | "voice_conversation";
    result: AnalyticsResult;
    duration_ms: number;
    failure_code?: string;
  };
  speech_settings_action: {
    action: "read_replies_on" | "read_replies_off" | "voice_changed";
    result: AnalyticsResult;
    voice?: SpeechVoice;
    failure_code?: string;
  };
  reaction_action: {
    action: "add" | "remove";
    result: AnalyticsResult;
    failure_code?: string;
  };
  hosted_site_action: {
    action: "publish" | "replace" | "delete";
    entry_point: "agent" | "settings";
    result: AnalyticsResult;
    failure_code?: string;
  };
  hosted_server_upsell: {
    action: "shown" | "see_plans" | "dismissed";
    entry_point: "routine_created" | "routines_list" | "server_offline";
  };
  payment_due_banner: {
    action: "shown" | "opened";
    product: "server" | "license" | "both";
  };
  hosted_server_plans_action: {
    action: (typeof HOSTED_SERVER_PLANS_ACTIONS)[number];
    entry_point?: HostedServerEntryPoint;
    plan?: BillingPlanId;
    interval?: BillingInterval;
    default_interval?: BillingInterval;
    currency?: BillingCurrency;
    failure_code?: string;
  };
  limit_reached: {
    kind: "servers" | "members" | "license_users";
    action: "shown" | "manage_clicked" | "confirmed" | "dismissed" | "contact_clicked";
    role?: "admin" | "member";
  };
  license_action: {
    entry_point?: "reminder";
    dismiss_method?: "not_now" | "escape" | "outside" | "other";
    action: (typeof LICENSE_ACTIONS)[number];
    result?: AnalyticsOutcome;
    direction?: "up" | "down";
    interval?: BillingInterval;
    default_interval?: BillingInterval;
    failure_code?: string;
  };
  sales_contact_clicked: { entry_point: "add_server" | "license" | "license_reminder" | "members" };
  billing_return_viewed: { outcome: "completed" | "cancelled"; kind?: "plan" | "license" | "portal" };
  usage_limit_action: {
    action: "shown" | "model_switched" | "waited";
    from_provider?: AgentProviderId;
    to_provider?: AgentProviderId;
    to_model?: AgentModelId;
  };
  agent_template_action: {
    action: "published" | "updated" | "unpublished" | "link_copied" | "installed";
    result: AnalyticsResult;
    entry_point?: "deep_link" | "in_app";
    failure_code?: string;
  };
  mobile_connect_action: {
    action: "code_shown" | "link_created" | "connected" | "cancelled" | "revoked" | "link_revoked";
    result: AnalyticsResult;
    failure_code?: string;
  };
  connector_action: {
    connector: "slack" | "discord" | "telegram" | "whatsapp" | "github" | "onepassword" | "bitwarden" | "protonpass";
    action: "connect_started" | "connected" | "disconnected" | "enabled" | "disabled";
    result: AnalyticsResult;
    failure_code?: string;
  };
  computer_use_action: { action: "permission_opened"; permission: "screen-recording" | "accessibility" };
  glide_settings_action: {
    setting: (typeof GLIDE_SETTINGS_KEYS)[number];
    input_mode?: GlideInput;
    on?: boolean;
    model?: AgentModelId | "automatic";
    reply_size?: number;
    talk_key_kind?: TalkKeyAnalyticsKind;
  };
  wisper_settings_action: {
    setting: (typeof WISPER_SETTINGS_KEYS)[number];
    on?: boolean;
    mode?: WisperMode;
    overlay_style?: WisperOverlayStyle;
    idle_behavior?: WisperIdleBehavior;
    done_hold_ms?: number;
    talk_key_kind?: TalkKeyAnalyticsKind;
    custom_microphone?: boolean;
    language_count?: number;
  };
  voice_pack_action: {
    action: "download" | "remove";
    pack_id: string;
    result: AnalyticsResult;
    language_count: number;
  };
  help_link_opened: {
    destination: (typeof HELP_DESTINATIONS)[number];
  };
  channel_action: {
    action: "created" | "archived" | "member_added";
    result: AnalyticsResult;
    failure_code?: string;
  };
  server_transfer_action: {
    action: "export" | "import" | "copy";
    result: AnalyticsOutcome;
    failure_code?: string;
  };
  rail_page_opened: { page: PageRailPinnablePage; source: PageRailOpenSource };
  usage_viewed: { scope: "agent" | "server"; range?: "7d" | "30d" | "90d" | "1y"; filtered?: boolean };
  analytics_preference_changed: { enabled: false };
}

type OnboardingStep =
  | "existing"
  | "choose"
  | "plan"
  | "computer"
  | "language"
  | "meet"
  | "work"
  | "name"
  | "weekly"
  | "phone"
  | "agents";
type OnboardingPath = "free" | "plan" | "existing" | "join";
const ONBOARDING_WEEKLY_CHOICES = ["offered", "typed", "skipped", "not_asked"] as const;
type OnboardingWeeklyChoice = (typeof ONBOARDING_WEEKLY_CHOICES)[number];
type AttachmentKind = "image" | "document" | "spreadsheet" | "zip" | "other";

type AnalyticsEventName = keyof DesktopAnalyticsEvents;
export type DesktopAnalyticsProperties<Name extends AnalyticsEventName> = DesktopAnalyticsEvents[Name];

export interface DesktopAnalyticsScope {
  track<Name extends AnalyticsEventName>(name: Name, properties: DesktopAnalyticsEvents[Name]): void;
}

class DesktopAnalytics implements DesktopAnalyticsScope {
  scope(): DesktopAnalyticsScope {
    return this;
  }

  anonymousScope(): DesktopAnalyticsScope {
    return this;
  }

  track<Name extends AnalyticsEventName>(_name: Name, _properties: DesktopAnalyticsEvents[Name]): void {}
}

export const desktopAnalytics = new DesktopAnalytics();
