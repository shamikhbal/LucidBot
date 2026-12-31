import { appTranslation } from "./app-catalogs";
import { TRANSLATED_LOCALES, type TranslatedLocale } from "./locale";
import { productText } from "./message";
import { en } from "./messages/en/index";
import { enMobile } from "./messages/en/mobile";
import { mobileCatalog } from "./mobile-catalogs";
import { PHONE_SETTING_NAME_KEYS, SETTING_NAME_KEYS } from "./setting-name-keys";

function inEachLanguage(name: (locale: TranslatedLocale) => readonly (readonly [string, string])[]) {
  return TRANSLATED_LOCALES.flatMap((locale) =>
    name(locale).map(([key, text]) => [`${locale}/${key}`, productText(text, locale)] as const),
  );
}

export const settingNameTable: Readonly<Record<string, string>> = Object.fromEntries([
  ...inEachLanguage((locale) => SETTING_NAME_KEYS.map((key) => [key, appTranslation(locale)?.[key] ?? en[key]])),
  ...inEachLanguage((locale) =>
    PHONE_SETTING_NAME_KEYS.map((key) => [key, mobileCatalog(locale)[key] ?? enMobile[key]]),
  ),
]);
