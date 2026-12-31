import { PROMOTION_CODE_PARAM, rememberPromotionCode } from "@openbot/contracts/promotion-code";
import { isReferralCode, REFERRAL_CODE_PARAM, rememberReferralCode } from "@openbot/contracts/referral";
import { isDynamicRecord } from "@openbot/contracts/runtime-values";

const SENSITIVE_QUERY_PARAMS = [REFERRAL_CODE_PARAM, PROMOTION_CODE_PARAM] as const;
const HISTORY_REFERRAL_CODE_KEY = "openbotReferralCode";

export function referralCodeFromHistoryState(state: object | null | undefined): string | undefined {
  if (!isDynamicRecord(state)) return undefined;
  const code = state[HISTORY_REFERRAL_CODE_KEY];
  return isReferralCode(code) ? code : undefined;
}

export function readHistoryReferralCode(): string | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    return referralCodeFromHistoryState(window.history.state);
  } catch {
    return undefined;
  }
}

export function clearHistoryReferralCode(win: Window): void {
  try {
    const state = win.history.state;
    if (!isDynamicRecord(state) || !(HISTORY_REFERRAL_CODE_KEY in state)) return;
    const nextState = Object.fromEntries(Object.entries(state).filter(([key]) => key !== HISTORY_REFERRAL_CODE_KEY));
    win.history.replaceState(nextState, "", `${win.location.pathname}${win.location.search}${win.location.hash}`);
  } catch {}
}

export function stripSensitiveQueryParams(win: Window): void {
  try {
    const now = Date.now();
    rememberPromotionCode(() => win.localStorage, win.location.href, now);
    rememberReferralCode(() => win.localStorage, win.location.href, now);
    const url = new URL(win.location.href);
    const rawRef = url.searchParams.get(REFERRAL_CODE_PARAM)?.toLowerCase();
    const refCode = isReferralCode(rawRef) ? rawRef : undefined;
    let changed = false;
    for (const name of SENSITIVE_QUERY_PARAMS) {
      if (!url.searchParams.has(name)) continue;
      url.searchParams.delete(name);
      changed = true;
    }
    if (!changed) return;
    const state = win.history.state;
    const nextState = refCode
      ? isDynamicRecord(state)
        ? { ...state, [HISTORY_REFERRAL_CODE_KEY]: refCode }
        : { [HISTORY_REFERRAL_CODE_KEY]: refCode }
      : state;
    win.history.replaceState(nextState, "", `${url.pathname}${url.search}${url.hash}`);
  } catch {}
}
