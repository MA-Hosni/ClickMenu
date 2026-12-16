import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import type { Language } from "@/lib/types";
import { copy } from "@/features/storefront/i18n/copy";
import RestaurantBrand from "./RestaurantBrand";

export default function RestaurantFooter({
  restaurantName,
  language,
}: {
  restaurantName: string;
  language: Language;
}) {
  const t = copy[language];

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
        <div className="flex gap-6.25 text-[0.8125rem] [@media(max-width:760px)]:flex-wrap [@media(max-width:760px)]:mt-6.25 [@media(max-width:760px)]:gap-5">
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
