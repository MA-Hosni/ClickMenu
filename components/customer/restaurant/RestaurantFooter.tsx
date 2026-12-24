import { contactHref, contactKeys } from "@/features/catalog/catalog-validation";
import type { RestaurantSettings } from "@/lib/types";
import { ArrowUpRight, Phone } from "lucide-react";
import Link from "next/link";
import type { Language } from "@/lib/types";
import { copy } from "@/features/storefront/i18n/copy";
import RestaurantBrand from "./RestaurantBrand";

export default function RestaurantFooter({
  settings,
  restaurantName,
  language,
}: {
  settings: RestaurantSettings;
  restaurantName: string;
  language: Language;
}) {
  const t = copy[language];
  const names = {
    facebook: "Facebook", instagram: "Instagram", tiktok: "TikTok",
    phone: t.callRestaurant + " " + restaurantName,
  };
  const icons = {
    facebook: <path fill="currentColor" d="M14 22v-9h3l.5-3.5H14V7c0-1.1.35-1.6 1.8-1.6H18V2.2C17 2.05 16 2 15 2c-3.3 0-5 2-5 5v2.5H7V13h3v9Z" />,
    instagram: <g fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.4" cy="6.6" r=".45"/></g>,
    tiktok: <path fill="currentColor" d="M13 2h3.5A5.7 5.7 0 0 0 22 7.5V11a9 9 0 0 1-5.5-1.9V16A6.5 6.5 0 1 1 10 9.5V13a3 3 0 1 0 3 3Z"/>,
  };

  return (
    <footer className="bg-footer text-footer-foreground py-6 print:hidden">
      <div className="flex justify-between items-center gap-x-6 gap-y-2 w-[min(1320px,88%)] mx-auto [@media(max-width:1100px)]:w-[90%] flex-wrap">
        <Link
          className="inline-flex items-center min-h-11 gap-2.25 font-serif text-[1.875rem] min-w-0 max-w-full font-semibold tracking-[-0.04em] [@media(max-width:1100px)]:text-[1.625rem] [@media(max-width:760px)]:text-[1.375rem] [@media(max-width:760px)]:gap-0.5 [@media(min-width:0px)_and_(max-width:350px)]:text-[1.25rem] arabic:tracking-[normal] arabic:leading-[1.35]"
          href="/"
        >
          <RestaurantBrand />
          <span className="[overflow-wrap:anywhere]">{restaurantName}</span>
        </Link>
        <div className="flex flex-wrap items-center empty:hidden">
          {contactKeys.map(key => {
            const href = contactHref(key, settings[key] ?? "");
            if (!href) return null;
            return (
              <a key={key} href={href} aria-label={names[key]} title={names[key]}
                target={key === "phone" ? undefined : "_blank"} rel="noopener noreferrer"
                className="grid size-11 shrink-0 scroll-mb-28 place-items-center rounded-full hover:bg-footer-foreground/10 hover:text-link-hover focus-visible:outline-2">
                {key === "phone" ? <Phone size={16} aria-hidden="true" /> :
                  <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24">{icons[key]}</svg>}
              </a>
            );
          })}
        </div>
        <div className="mt-2 flex basis-full flex-wrap items-center justify-between gap-x-4 border-t border-footer-foreground/20 pt-2 text-[0.8125rem]">
          <span className="opacity-80">{t.powered}</span>
          <a href="/admin" className="inline-flex min-h-11 items-center gap-1 font-medium hover:underline underline-offset-4 focus-visible:outline-2">
            {t.owner}
            <ArrowUpRight size={14} aria-hidden="true" className="rtl:-scale-x-100" />
          </a>
        </div>
      </div>
    </footer>
  );
}
