"use client";

import { createContext, createElement, useCallback, useContext, useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { localeCookies, localeDirection, localeKeys, localeSurface, parseLanguage, type LocalePreferences, type LocaleSurface } from "./locale";
import type { Language } from "./types";

const LocaleContext = createContext<{
  preferences: LocalePreferences;
  fallback: Language;
  chooseLanguage: (surface: LocaleSurface, language: Language) => void;
}>({
  fallback: "en",
  preferences: { storefront: null, admin: null },
  chooseLanguage: () => {},
});

function savePreference(surface: LocaleSurface, language: Language) {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${localeCookies[surface]}=${language}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
  try { localStorage.setItem(localeKeys[surface], language); } catch {}
}

export function LocaleProvider({ initial, fallback, children }: { initial: LocalePreferences; fallback: Language; children: ReactNode }) {
  const [preferences, setPreferences] = useState(initial);
  const pathname = usePathname();
  const language = preferences[localeSurface(pathname)] ?? fallback;

  const chooseLanguage = useCallback((surface: LocaleSurface, value: Language) => {
    savePreference(surface, value);
    setPreferences((current) => ({ ...current, [surface]: value }));
  }, []);

  useEffect(() => {
    const migrate = (surface: LocaleSurface) => {
      if (initial[surface] !== null) return;
      try {
        const saved = parseLanguage(localStorage.getItem(localeKeys[surface]));
        if (saved) chooseLanguage(surface, saved);
      } catch {}
    };
    migrate("storefront");
    migrate("admin");
  }, [chooseLanguage, initial]);

  useLayoutEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = localeDirection(language);
  }, [language]);

  return createElement(LocaleContext.Provider, { value: { preferences, fallback, chooseLanguage } }, children);
}

export function useLocale(surface: LocaleSurface) {
  const { preferences, fallback, chooseLanguage } = useContext(LocaleContext);
  const selectLanguage = useCallback((language: Language) => chooseLanguage(surface, language), [chooseLanguage, surface]);
  return [preferences[surface] ?? fallback, selectLanguage] as const;
}
