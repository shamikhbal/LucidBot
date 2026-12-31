import { BILLING_CURRENCIES, type BillingCurrency, isBillingAmount } from "@openbot/contracts/billing";
import { isOneOf } from "@openbot/contracts/runtime-values";
import type { StripeEvent } from "./stripe-client";

const STRIPE_ID_PATTERN = /^[A-Za-z0-9_]{1,250}$/u;

type PaymentReversalType = "payment_refunded" | "refund_failed" | "payment_disputed" | "dispute_lost";

export interface PaymentReversal {
  type: PaymentReversalType;
  objectId: string;
  paymentIntentId: string;
  amount: number;
  currency: BillingCurrency | null;
}

export function paymentReversal(event: StripeEvent): PaymentReversal | null {
  const object = event.data.object;
  const status = stringValue(object.status);
  const type: PaymentReversalType | null =
    (event.type === "refund.created" || event.type === "refund.updated") && status === "succeeded"
      ? "payment_refunded"
      : event.type === "refund.failed"
        ? "refund_failed"
        : event.type === "charge.dispute.created"
          ? "payment_disputed"
          : event.type === "charge.dispute.closed" && status === "lost"
            ? "dispute_lost"
            : null;
  if (!type) return null;
  const objectId = stringValue(object.id);
  const intent = recordValue(object.payment_intent);
  const paymentIntentId = stringValue(object.payment_intent) ?? stringValue(intent?.id);
  if (!objectId || !STRIPE_ID_PATTERN.test(objectId) || !paymentIntentId || !STRIPE_ID_PATTERN.test(paymentIntentId))
    return null;
  if (!isBillingAmount(object.amount)) return null;
  return {
    type,
    objectId,
    paymentIntentId,
    amount: object.amount,
    currency: billingCurrency(stringValue(object.currency)),
  };
}

export function isDisputeInquiry(event: StripeEvent): boolean {
  return (
    event.type === "charge.dispute.created" && stringValue(event.data.object.status)?.startsWith("warning_") === true
  );
}

export function withoutTax(amount: number, total: unknown, totalExcludingTax: unknown): number {
  if (!isBillingAmount(total) || total === 0 || !isBillingAmount(totalExcludingTax) || totalExcludingTax >= total)
    return amount;
  return Math.round((amount * totalExcludingTax) / total);
}

function stringValue(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function recordValue(value: unknown): StripeEvent["data"]["object"] | null {
  return isStripeObject(value) ? value : null;
}

function isStripeObject(value: unknown): value is StripeEvent["data"]["object"] {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function billingCurrency(value: string | null): BillingCurrency | null {
  const currency = value?.toLowerCase();
  return currency && isOneOf(BILLING_CURRENCIES, currency) ? currency : null;
}
