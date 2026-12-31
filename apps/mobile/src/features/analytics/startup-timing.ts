import { isNumber } from "@openbot/contracts/runtime-values";
import { createListeners } from "@/shared/lib/listeners";

declare global {
  interface Performance {
    readonly rnStartupTiming?: {
      readonly startTime?: number | null;
    };
  }
}

type StartupMark = "preferences" | "session" | "content";

const marks = new Map<StartupMark, number>();
const { subscribe, notify } = createListeners();

function nativeStartTiming() {
  try {
    return performance.rnStartupTiming ?? null;
  } catch {
    return null;
  }
}

export function appStartTime(): number | null {
  const start = nativeStartTiming()?.startTime;
  return isNumber(start) && Number.isFinite(start) && start > 0 ? start : null;
}

export function markStartup(mark: StartupMark): void {
  if (marks.has(mark)) return;
  marks.set(mark, performance.now());
  notify();
}

export const subscribeStartup = subscribe;

export function startupContentShown(): boolean {
  return marks.has("content");
}
