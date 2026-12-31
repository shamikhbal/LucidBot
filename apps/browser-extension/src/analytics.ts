import type { AskChoice, AskKind } from "./client-browser-messages";

type Result = "succeeded" | "failed";
type ResultOrCancelled = Result | "cancelled";
export type SignInMethod = "web" | "email" | "app";
export type SignInFailureCode = (typeof SIGN_IN_FAILURE_CODES)[number];
type XReplyAction = "queued" | "sent" | "retry" | "dropped" | "notification_opened";

export const SIGN_IN_FAILURE_CODES = [
  "invalid_sign_in_code",
  "invalid_company_sign_in_code",
  "company_sign_in_required",
  "auth_api_unavailable",
  "unknown",
] as const;

interface ExtensionEvents {
  extension_installed: { reason: "install" | "update"; from_version?: string };
  extension_opened: { signed_in: boolean };
  account_sign_in_completed: { method: SignInMethod; result: ResultOrCancelled; failure_code?: SignInFailureCode };
  account_sign_out: { reason: "user" | "session_ended" };
  message_send: { target: "chat" | "thread" | "new_thread" | "channel"; result: Result };
  voice_transcription: { result: Result; audio_duration_seconds: number; empty?: boolean };
  agent_action: { action: "create"; result: Result };
  channel_action: { action: "created"; result: Result };
  folder_action: { action: "created"; result: Result };
  agent_input_action: { kind: "prompt" | "approval"; decision: "answered" | "accept" | "decline"; result: Result };
  x_reply_action: { action: XReplyAction; attempts?: number; reached?: boolean };
  browser_sharing_action: { action: "site_removed" | "enabled" | "disabled" };
  browser_sharing_ask: { kind: AskKind; choice: AskChoice | "timeout" | "unshown" };
}

export function track<Name extends keyof ExtensionEvents>(
  _name: Name,
  _properties: ExtensionEvents[Name],
): Promise<void> {
  return Promise.resolve();
}

export function withResult<T>(work: Promise<T>, _record: (result: Result) => unknown): Promise<T> {
  return work;
}
