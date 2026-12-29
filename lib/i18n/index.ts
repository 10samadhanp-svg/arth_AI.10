import { en, type TranslationKey } from "./en";
import { mr } from "./mr";
import { hi } from "./hi";

export const UI_LANGUAGES = ["en", "mr", "hi"] as const;
export type UiLanguage = (typeof UI_LANGUAGES)[number];

export const UI_LANG_COOKIE = "arthai_ui_lang";

export const UI_LANGUAGE_LABELS: Record<UiLanguage, string> = {
  en: "English",
  mr: "मराठी (Marathi)",
  hi: "हिन्दी (Hindi)",
};

const DICTS: Record<UiLanguage, Partial<Record<TranslationKey, string>>> = {
  en,
  mr,
  hi,
};

export function normalizeUiLanguage(value: unknown): UiLanguage {
  return value === "mr" || value === "hi" ? value : "en";
}

/**
 * Translates a UI key in the selected interface language, ALWAYS falling back
 * to English for any missing entry.
 */
export function translate(lang: UiLanguage, key: TranslationKey): string {
  return DICTS[lang]?.[key] ?? en[key] ?? key;
}

export type { TranslationKey };
