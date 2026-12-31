import { type Message, productText } from "./message";
import { source as en } from "./messages/en/source";
import type { SourceMessages } from "./source-english";
import { sourceMatcher } from "./source-matcher";

export type { TranslatedLocale } from "./locale";
export { type SourceMessages, sourceText } from "./source-english";

const POOL_SIGN_IN_KEYS: ReadonlySet<string> = new Set<keyof SourceMessages>([
  "error.provider.poolSignedOut",
  "error.provider.poolSignedOutNamed",
]);

export function sourceTextValues(text: string, key: keyof SourceMessages): Readonly<Record<string, string>> | null {
  return sourceMatcher.values(text, key);
}

export function matchingSourceKeys(text: string): readonly string[] {
  return sourceMatcher.matchingKeys(text);
}

const templates: Readonly<Record<string, Message>> = en;

export function isFixedSourceText(text: string): boolean {
  return matchingSourceKeys(text).some((key) => {
    const message = templates[key];
    return typeof message === "string" && productText(message, "en") === text;
  });
}

export function isPoolSignInText(text: string): boolean {
  return matchingSourceKeys(text).some((key) => POOL_SIGN_IN_KEYS.has(key));
}
