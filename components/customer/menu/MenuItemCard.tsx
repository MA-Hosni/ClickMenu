"use client";

import { Button } from "@/components/ui/button";

import { Leaf, Plus } from "lucide-react";
import { cn } from "cn";
import type { Language, MenuItem } from "../../../lib/types";
import { formatTndPrice } from "../../../lib/money";
import { hasPlantBasedFlag } from "../../../lib/dietary";
import { pickText } from "../../../lib/text";
import { copy } from "../../../features/storefront/i18n/copy";
import Photo from "../shared/Photo";

export default function MenuItemCard({
  item,
  language,
  headingLevel,
  index,
  onSelect,
  onQuickAdd,
  orderingEnabled = true,
  canInspectUnavailable = false,
}: {
  item: MenuItem;
  language: Language;
  headingLevel: "h2" | "h3";
  index: number;
  onSelect: (item: MenuItem) => void;
  onQuickAdd: (item: MenuItem) => void;
  orderingEnabled?: boolean;
  canInspectUnavailable?: boolean;
}) {
  const t = copy[language];
  const Heading = headingLevel;

  return (
    <article
      className="flex flex-wrap gap-5 min-w-0 py-2.5 [@media(max-width:1100px)]:gap-3.5 [@media(max-width:760px)]:gap-4.25 [@media(max-width:350px)]:gap-3! [@media(max-width:760px)]:min-h-35"
      data-reveal="item"
      style={{ "--reveal-i": index % 4 } as React.CSSProperties}
    >
      <Button variant="unstyled"
        className={cn(
          "p-0 border-0 bg-card overflow-hidden rounded-lg flex-[0_0_180px] w-45 h-45 [@media(max-width:1100px)]:w-35 [@media(max-width:1100px)]:h-37.5 [@media(max-width:1100px)]:flex-[0_0_140px] [@media(max-width:760px)]:w-28 [@media(max-width:760px)]:h-32.5 [@media(max-width:760px)]:flex-[0_0_112px] [@media(max-width:350px)]:w-22.5! [@media(max-width:350px)]:flex-[0_0_90px]!",
          "[&>img]:w-full [&>img]:h-full [&>img]:[transition:transform_0.3s] [&>div]:w-full [&>div]:h-full [&>div]:[transition:transform_0.3s] [@media(hover:hover)_and_(pointer:fine)]:hover:[&>img]:transform-[scale(1.04)]",
          !item.available && "grayscale-[0.7]",
        )}
        disabled={!item.available && !canInspectUnavailable}
        onClick={() => onSelect(item)}
        aria-label={`${t.customize}: ${pickText(item.name, language)}`}
      >
        <Photo src={item.image} alt={pickText(item.name, language)} />
      </Button>
      <div className="flex flex-col flex-[1_1_10rem] min-w-0 py-0.75 [overflow-wrap:anywhere]">
        <div className="flex items-center gap-2.5">
          <Heading className="font-sans font-medium tracking-normal text-[1.125rem] leading-snug rtl:leading-relaxed">
            {pickText(item.name, language)}
          </Heading>
          {hasPlantBasedFlag(item) && (
            <Leaf className="shrink-0 text-primary-text" size={15} aria-label={item.dietaryFlags.includes("vegetarian") ? t.dietaryVegetarian : t.dietaryVegan} />
          )}
        </div>
        {item.dietaryFlags.length > 0 && (
          <ul className="mt-1.5 flex flex-wrap gap-x-2.5 gap-y-1 text-xs text-muted-foreground" aria-label={t.dietaryInformation}>
            {item.dietaryFlags.map((flag) => (
              <li key={flag}>{flag === "vegetarian" ? t.dietaryVegetarian
                : flag === "vegan" ? t.dietaryVegan
                  : flag === "gluten_free" ? t.dietaryGlutenFree : t.dietarySpicy}</li>
            ))}
          </ul>
        )}
        <p className="mt-2.25 max-w-[34ch] text-[1rem] leading-[1.55] text-foreground-soft [@media(max-width:760px)]:mt-1.5">
          {pickText(item.description, language)}
        </p>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2.5 pt-3.25 [@media(max-width:760px)]:pt-2.5">
          <strong className="money text-base font-semibold">
            {formatTndPrice(item.price, language)}
          </strong>
          {orderingEnabled && (
            <Button variant="unstyled"
              className={cn(
                "flex max-w-full items-center gap-2.5 min-h-11 rounded-[30px] border border-primary bg-primary text-primary-foreground font-medium text-[0.9375rem] py-1.75 px-4 [transition:transform_var(--dur-quick)_var(--ease-out),background-color_150ms_ease,color_150ms_ease] hover:not-disabled:bg-primary-strong hover:not-disabled:border-primary-strong active:not-disabled:scale-[0.97] active:not-disabled:translate-y-0 motion-reduce:active:not-disabled:scale-none motion-reduce:active:not-disabled:translate-y-0",
                item.available
                  ? "[@media(max-width:760px)]:py-1.5 [@media(max-width:760px)]:px-3.5"
                  : "border-0 bg-transparent text-muted-foreground font-normal text-[0.875rem] whitespace-normal py-2 px-0",
              )}
              disabled={!item.available}
              onClick={() => onQuickAdd(item)}
              aria-label={`${t.add} ${pickText(item.name, language)}`}
            >
              {item.available ? (
                <>
                  {t.add}
                  <Plus size={15} />
                </>
              ) : (
                t.sold
              )}
            </Button>
          )}
          {!orderingEnabled && !item.available && (
            <span className="border-0 bg-transparent text-muted-foreground font-normal text-[0.875rem] whitespace-normal py-2 px-0">
              {t.sold}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
