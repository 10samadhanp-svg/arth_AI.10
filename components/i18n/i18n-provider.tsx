"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  UI_LANG_COOKIE,
  normalizeUiLanguage,
  translate,
  type TranslationKey,
  type UiLanguage,
} from "@/lib/i18n";

interface I18nContextValue {
  uiLanguage: UiLanguage;
  setUiLanguage: (lang: UiLanguage) => void;
  t: (key: TranslationKey) => string;
}

const I18nContext = createContext<I18nContextValue>({
  uiLanguage: "en",
  setUiLanguage: () => {},
  t: (key) => translate("en", key),
});

export function writeUiLanguageCookie(lang: UiLanguage): void {
  if (typeof document === "undefined") return;
  document.cookie = `${UI_LANG_COOKIE}=${encodeURIComponent(lang)}; Path=/; Max-Age=31536000; SameSite=Lax`;
}

export interface I18nProviderProps {
  initialLanguage?: UiLanguage;
  children: ReactNode;
}

export function I18nProvider({
  initialLanguage = "en",
  children,
}: I18nProviderProps) {
  const [uiLanguage, setUiLanguageState] = useState<UiLanguage>(
    normalizeUiLanguage(initialLanguage)
  );

  const setUiLanguage = useCallback((lang: UiLanguage) => {
    const clean = normalizeUiLanguage(lang);
    setUiLanguageState(clean);
    writeUiLanguageCookie(clean);
  }, []);

  const t = useCallback(
    (key: TranslationKey) => translate(uiLanguage, key),
    [uiLanguage]
  );

  const value = useMemo(
    () => ({ uiLanguage, setUiLanguage, t }),
    [uiLanguage, setUiLanguage, t]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}
