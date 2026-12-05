"use client";

import { Button } from "@/components/ui/button";

import { useEffect, useRef } from "react";
import { ShoppingBag } from "lucide-react";
import Link from "next/link";
import type { Language } from "../../../lib/types";
import { copy } from "../../../features/storefront/i18n/copy";
import RestaurantBrand from "./RestaurantBrand";

export default function RestaurantHeader({
  restaurantName,
  language,
  itemCount,
  showCart = true,
  onLanguageChange,
  onOpenCart,
}: {
  restaurantName: string;
  language: Language;
  itemCount: number;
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
        className="fixed -top-15 left-4 z-100 bg-primary text-primary-foreground p-3 focus:top-3"
        href="#menu"
      >
        Skip to menu
      </a>
      <header className="flex h-27.5 items-center gap-8 w-[min(1320px,88%)] mx-auto [@media(max-width:1100px)]:h-22.5 [@media(max-width:1100px)]:w-[90%] [@media(max-width:760px)]:h-20.5 [@media(max-width:760px)]:gap-2.5 print:hidden">
        <Link
          className="inline-flex items-center min-h-11 gap-2.25 font-serif text-[1.875rem] whitespace-nowrap font-semibold tracking-[-0.04em] [@media(max-width:1100px)]:text-[1.625rem] [@media(max-width:760px)]:text-[1.375rem] [@media(max-width:760px)]:gap-0.5 [@media(min-width:0px)_and_(max-width:350px)]:text-[1.25rem] [@media(max-width:760px)]:min-w-0 [@media(max-width:760px)]:max-w-[calc(100%-112px)] [@media(min-width:0px)_and_(max-width:350px)]:max-w-[calc(100%-100px)] arabic:tracking-[normal] arabic:leading-[1.35]"
          href="/"
          aria-label={`${restaurantName} home`}
        >
          <RestaurantBrand />
          <span className="[@media(max-width:760px)]:overflow-hidden [@media(max-width:760px)]:text-ellipsis">
            {restaurantName}
          </span>
        </Link>
        <nav
          className="flex items-center gap-9 mx-auto text-[0.9375rem] [@media(max-width:1100px)]:gap-5.5 [@media(max-width:760px)]:hidden"
          aria-label="Main navigation"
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
        <div className="flex items-center gap-5 [@media(max-width:760px)]:ms-auto [@media(max-width:760px)]:gap-2.25 [@media(min-width:0px)_and_(max-width:350px)]:gap-1.75">
          <label>
            <span className="sr-only">Language</span>
            <select
              className="border-0 bg-transparent text-[0.8125rem] min-h-11 py-0 px-1 text-foreground cursor-pointer [@media(min-width:0px)_and_(max-width:350px)]:text-[0.75rem]"
              aria-label="Language"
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
      </header>
    </>
  );
}
