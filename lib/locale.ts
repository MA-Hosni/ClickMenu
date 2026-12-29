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

// Keep detected language separate from saved choices so a browser preference
// never overwrites a user's choice or suppresses legacy localStorage migration.
export function browserLanguage(header: string | null): Language {
  let best: Language = "en";
  let weight = 0;
  for (const item of (header ?? "").split(",")) {
    const [range, parameter, extra] = item.trim().toLowerCase().split(";");
    if (extra !== undefined || !/^(en|fr|ar)(-[a-z0-9]{1,8})*$/.test(range.trim())) continue;
    const language = parseLanguage(range.trim().split("-")[0]);
    if (!language) continue;
    const quality = parameter === undefined ? "1" : parameter.trim().match(/^q=(0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/)?.[1];
    if (quality && Number(quality) > weight) {
      best = language;
      weight = Number(quality);
    }
  }
  return best;
}
