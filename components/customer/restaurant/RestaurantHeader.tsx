"use client";

import { Button } from "@/components/ui/button";

import { useEffect, useRef } from "react";
import { ShoppingBag } from "lucide-react";
import Link from "next/link";
import type { Language } from "../../../lib/types";
import { copy } from "../../../features/storefront/i18n/copy";
import { ClubEntry } from "./ClubEntry";
import RestaurantBrand from "./RestaurantBrand";

export default function RestaurantHeader({
  restaurantName,
  language,
  itemCount,
  table = false,
  showCart = true,
  onLanguageChange,
  onOpenCart,
}: {
  restaurantName: string;
  language: Language;
  itemCount: number;
  table?: boolean;
  showCart?: boolean;
  onLanguageChange: (language: Language) => void;
  onOpenCart: () => void;
}) {
  const t = copy[language];
  const bagRef = useRef<HTMLButtonElement>(null);
  const lastCount = useRef<number | null>(null);

  useEffect(() => {
    const previous = lastCount.current;
    lastCount.current = itemCount;
    const bag = bagRef.current;
    if (!bag || previous === null || itemCount <= previous) return;
    bag.classList.remove("bump");
    void bag.offsetWidth;
    bag.classList.add("bump");
  }, [itemCount]);

  return (
    <>
      <a
        className="fixed -translate-y-full top-0 start-4 focus:translate-y-0 z-100 bg-primary text-primary-foreground p-3 focus:top-3"
        href="#menu"
      >
        {t.skipMenu}
      </a>
      <header data-restaurant-header="" className="sticky top-0 z-20 border-b border-border bg-background/95 backdrop-blur-md print:hidden">
        <div className="flex flex-wrap min-h-21 items-center gap-x-5 w-[min(1320px,88%)] mx-auto [@media(max-width:1100px)]:min-h-18 [@media(max-width:1100px)]:w-[90%] [@media(max-width:760px)]:min-h-16 [@media(max-width:760px)]:gap-2.5 max-[420px]:gap-y-0 print:hidden">
          <Link
            className="inline-flex min-w-0 max-w-full flex-1 lg:flex-initial lg:max-w-[28%] max-[420px]:flex-none max-[420px]:w-full max-[420px]:justify-center max-[420px]:min-h-8 items-center min-h-11 gap-2.25 font-serif text-[1.875rem] font-semibold tracking-[-0.04em] [@media(max-width:1100px)]:text-[1.625rem] [@media(max-width:760px)]:text-[1.375rem] [@media(max-width:760px)]:gap-0.5 [@media(min-width:0px)_and_(max-width:350px)]:text-[1.25rem] arabic:tracking-[normal] arabic:leading-[1.35]"
            href="/"
            aria-label={`${restaurantName} · ${t.home}`}
          >
            <RestaurantBrand />
            <span className="min-w-0 truncate">
              {restaurantName}
            </span>
          </Link>
          <nav
            className="flex items-center gap-9 mx-auto text-[0.9375rem] [@media(max-width:1100px)]:gap-5.5 max-lg:hidden"
            aria-label={t.mainNavigation}
          >
            <a className="hover:text-link-hover" href="#menu">
              {t.menu}
            </a>
            <a className="hover:text-link-hover" href="#story">
              {t.story}
            </a>
            <a className="hover:text-link-hover" href="#visit">
              {t.visit}
            </a>
          </nav>
          <div className="flex items-center gap-3 ms-auto flex-wrap justify-end max-[420px]:w-full max-[420px]:justify-between max-[420px]:pb-2 [@media(max-width:760px)]:gap-2.25 [@media(min-width:0px)_and_(max-width:350px)]:gap-1.75">
            <ClubEntry language={language} table={table} />
            <label>
              <span className="sr-only">{t.languageLabel}</span>
              <select
                className="border-0 bg-transparent text-[0.8125rem] min-h-11 py-0 px-1 text-foreground cursor-pointer [@media(min-width:0px)_and_(max-width:350px)]:text-[0.75rem]"
                value={language}
                onChange={(event) =>
                  onLanguageChange(event.target.value as Language)
                }
              >
                <option value="en">EN</option>
                <option value="fr">FR</option>
                <option value="ar">عربي</option>
              </select>
            </label>
            {showCart && (
              <Button variant="unstyled"
                ref={bagRef}
                className="flex items-center justify-center gap-2.5 rounded-[50px] border-0 bg-primary text-primary-foreground py-3.25 px-5 text-[0.875rem] min-h-11.5 [transition:transform_var(--dur-quick)_var(--ease-out),background-color_150ms_ease,color_150ms_ease] active:scale-[0.97] active:translate-y-0 motion-reduce:active:scale-none motion-reduce:active:translate-y-0 [&.bump]:animate-[cart-bump_260ms_var(--ease-out)] [@media(max-width:760px)]:py-2.5 [@media(max-width:760px)]:px-3.25 [@media(max-width:760px)]:min-h-11 [@media(max-width:760px)]:gap-1.75 [@media(min-width:0px)_and_(max-width:350px)]:p-2.5"
                aria-label={`${t.cart} (${itemCount})`}
                onClick={onOpenCart}
              >
                <ShoppingBag size={20} />
                <span>{itemCount}</span>
              </Button>
            )}
          </div>
        </div>
      </header>
    </>
  );
}
