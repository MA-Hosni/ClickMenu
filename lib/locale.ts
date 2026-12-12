import type { Language } from "./types";

export const localeKeys = {
  storefront: "tabletap:language",
  admin: "tabletap:admin-language",
} as const;

export const localeCookies = {
  storefront: "clickmenu-language",
  admin: "clickmenu-admin-language",
} as const;

export type LocaleSurface = keyof typeof localeCookies;
export type LocalePreferences = Record<LocaleSurface, Language | null>;

export function parseLanguage(value: unknown): Language | null {
  return value === "en" || value === "fr" || value === "ar" ? value : null;
}

export function localeSurface(pathname: string): LocaleSurface {
  return pathname === "/admin" || pathname.startsWith("/admin/") ? "admin" : "storefront";
}

export function localeDirection(language: Language) {
  return language === "ar" ? "rtl" : "ltr";
}
