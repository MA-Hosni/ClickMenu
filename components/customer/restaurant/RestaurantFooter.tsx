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
    <footer className="bg-footer text-footer-foreground pt-10 pb-6.5 [@media(max-width:760px)]:pt-7.5 print:hidden">
      <div className="flex justify-between items-center gap-7.5 w-[min(1320px,88%)] mx-auto [@media(max-width:1100px)]:w-[90%] [@media(max-width:760px)]:block">
        <Link
          className="inline-flex items-center min-h-11 gap-2.25 font-serif text-[1.875rem] min-w-0 max-w-full font-semibold tracking-[-0.04em] [@media(max-width:1100px)]:text-[1.625rem] [@media(max-width:760px)]:text-[1.375rem] [@media(max-width:760px)]:gap-0.5 [@media(min-width:0px)_and_(max-width:350px)]:text-[1.25rem] arabic:tracking-[normal] arabic:leading-[1.35]"
          href="/"
        >
          <RestaurantBrand />
          <span className="[overflow-wrap:anywhere]">{restaurantName}</span>
        </Link>
        <div className="flex flex-wrap items-center gap-1 text-[0.8125rem] [@media(max-width:760px)]:mt-6.25 [@media(max-width:760px)]:gap-1">
          {contactKeys.map(key => {
            const href = contactHref(key, settings[key] ?? "");
            if (!href) return null;
            return (
              <a key={key} href={href} aria-label={names[key]} title={names[key]}
                target={key === "phone" ? undefined : "_blank"} rel="noopener noreferrer"
                className="grid size-11 shrink-0 scroll-mb-28 place-items-center rounded-full hover:text-link-hover focus-visible:outline-2">
                {key === "phone" ? <Phone size={20} aria-hidden="true" /> :
                  <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24">{icons[key]}</svg>}
              </a>
            );
          })}
          <a
            className="flex gap-1.25 items-center min-h-11 hover:text-link-hover"
            href="/admin"
          >
            {t.owner}
            <ArrowUpRight size={14} />
          </a>
        </div>
      </div>
      <div className="flex justify-between gap-3.75 text-[0.8125rem] mt-9.5 opacity-75 w-[min(1320px,88%)] mx-auto [@media(max-width:1100px)]:w-[90%] [@media(max-width:760px)]:flex-col [@media(max-width:760px)]:gap-1.75 [@media(max-width:760px)]:mt-7">
        <span>{t.powered} ↗</span>
      </div>
    </footer>
  );
}
