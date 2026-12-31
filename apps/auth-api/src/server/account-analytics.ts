import type { BillingCurrency, BillingInterval, BillingPlanId } from "@openbot/contracts/billing";
import type { CancelFeedback } from "@openbot/contracts/cancel-feedback";
import type { CreditMediaGenerationKind, CreditMediaWallet } from "@openbot/contracts/credit-media";
import type { CreditTransferDirection } from "@openbot/contracts/credits";
import type { FirstTouch } from "@openbot/contracts/first-touch";
import type { HostedServerEntryPoint, HostedServerError, HostedServerSize } from "@openbot/contracts/hosted-servers";
import type { CreditCodeLimit, CreditCodeOutcome } from "./credit-codes";

export type BillingAction =
  | "checkout_started"
  | "plan_started"
  | "plan_changed"
  | "cancel_scheduled"
  | "cancel_reason_given"
  | "cancel_withdrawn"
  | "plan_ended"
  | "portal_opened";

type HostedServerAction =
  | "provisioned"
  | "ready"
  | "setup_failed"
  | "idle_stopped"
  | "woken"
  | "resized"
  | "plan_stopped"
  | "renewed"
  | "deleted";

export type PlanChangeDirection = "up" | "down";
export const MAX_HOSTED_START_MS = 2 * 60 * 60 * 1000;
export type PlanEndReason = "canceled" | "unpaid";
export type AccountSurface = "desktop" | "mobile" | "web";
export type AttributionSource = "sign_in";

export type EmailKind =
  | "sign_in_code"
  | "team_invite"
  | "contact"
  | "welcome"
  | "license"
  | "owner_transfer"
  | "server_ready"
  | "payment_failed"
  | "computer_link";
export type EmailResult = "accepted" | "rate_limited" | "unknown" | "failed";
export type EmailMailbox = "primary" | "overflow" | "overflow_2" | "overflow_3";

type CreditAction =
  | "checkout_started"
  | "purchased"
  | "checkout_expired"
  | "reversed"
  | "moved"
  | "granted"
  | "grant_expired"
  | "redeemed"
  | "media_started"
  | "media_charged"
  | "media_released";

export interface CreditActionEvent {
  name: "credit_action";
  action: CreditAction;
  wallet: CreditMediaWallet;
  credits: number;
  creditsHeld?: number;
  currency?: BillingCurrency;
  amount?: number | null;
  direction?: CreditTransferDirection;
  earlyStart?: boolean;
  modelId?: string;
  kind?: CreditMediaGenerationKind | null;
  outcome?: "completed" | "failed" | "canceled" | "refused" | "abandoned" | "expired" | null;
  reason?: string;
  resolution?: string | null;
  duration?: number | null;
  count?: number;
  audio?: boolean;
  campaign?: string;
  multiUse?: boolean;
}

interface CreditCodeRedeemEvent {
  name: "credit_code_redeem";
  outcome: CreditCodeOutcome;
  wallet: CreditMediaWallet;
  limit?: CreditCodeLimit;
  campaign?: string;
  multiUse?: boolean;
  credits?: number;
}

export type AccountAnalyticsEvent =
  | {
      name: "billing_action";
      action: BillingAction;
      product?: "server" | "license";
      plan?: BillingPlanId;
      users?: number;
      direction?: PlanChangeDirection;
      entryPoint?: HostedServerEntryPoint;
      interval?: BillingInterval;
      defaultInterval?: BillingInterval;
      currency?: BillingCurrency;
      amount?: number | null;
      flow?: "manage" | "update" | "cancel";
      reactivated?: boolean;
      endReason?: PlanEndReason;
      beforeFirstPayment?: boolean;
      cancelFeedback?: CancelFeedback | null;
    }
  | { name: "account_created"; surface: AccountSurface; firstTouch: FirstTouch | null }
  | { name: "account_attributed"; via: AttributionSource; firstTouch: FirstTouch }
  | {
      name: "hosted_server_action";
      action: HostedServerAction;
      plan?: BillingPlanId;
      size?: HostedServerSize;
      reason?: "create" | "message" | "restart" | "schedule" | "retention";
      error?: HostedServerError | null;
      durationMs?: number;
      machine?: "pool" | "boat";
    }
  | { name: "email_sent"; kind: EmailKind; result: EmailResult; mailbox: EmailMailbox }
  | { name: "email_fallback_sent"; kind: EmailKind; result: EmailResult; reason: "smtp_refused" }
  | CreditActionEvent
  | CreditCodeRedeemEvent;

export interface AccountAnalytics {
  track(accountId: string | null, event: AccountAnalyticsEvent): void;
}

export const NO_ACCOUNT_ANALYTICS: AccountAnalytics = { track: () => undefined };
