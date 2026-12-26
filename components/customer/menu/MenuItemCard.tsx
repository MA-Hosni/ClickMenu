"use client";

import { rewards } from "@/features/storefront/i18n/rewards";
import { Button } from "@/components/ui/button";

import { Plus } from "lucide-react";
import { cn } from "cn";
import type { Language, MenuItem } from "../../../lib/types";
import { formatTndPrice } from "../../../lib/money";
import { pickText } from "../../../lib/text";
import { copy } from "../../../features/storefront/i18n/copy";
import Photo from "../shared/Photo";

export default function MenuItemCard({
  eligible,
  item,
  language,
  headingLevel,
  index,
  onSelect,
  onQuickAdd,
  orderingEnabled = true,
  canInspectUnavailable = false,
}: {
  eligible?: "eligible" | "minimum" | "conditional";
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
    <article className="@container min-w-0">
      <div className="grid gap-3 @min-[17rem]:grid-cols-[40%_1fr] @min-[28rem]:gap-5">
        <Button
          variant="unstyled"
          className={cn(
            "relative w-full h-44 @min-[17rem]:h-auto @min-[17rem]:min-h-40! max-h-60 overflow-hidden bg-card rounded-lg border-0 [&_span]:hidden",
            !item.available && "grayscale-[0.7]",
          )}
          disabled={!item.available && !canInspectUnavailable}
          onClick={() => onSelect(item)}
          aria-label={`${t.customize}: ${pickText(item.name, language)}`}
        >
          <Photo
            eager={index === 0}
            className="absolute inset-0 w-full h-full object-cover"
            src={item.image}
            alt={pickText(item.name, language)}
          />
        </Button>
        <div className="flex flex-col min-w-0 [overflow-wrap:anywhere]">
          {eligible && <strong className="text-sm text-primary">{rewards[language][eligible]}</strong>}
          <Heading className="font-sans font-semibold tracking-normal text-lg leading-tight rtl:leading-relaxed">
            <bdi>{pickText(item.name, language)}</bdi>
          </Heading>
          {item.dietaryFlags.length > 0 && (
            <ul
              className="mt-1.5 flex flex-wrap gap-x-2.5 gap-y-1 text-xs text-muted-foreground"
              aria-label={t.dietaryInformation}
            >
              {item.dietaryFlags.map((flag) => (
                <li key={flag}>
                  {flag === "vegetarian"
                    ? t.dietaryVegetarian
                    : flag === "vegan"
                      ? t.dietaryVegan
                      : flag === "gluten_free"
                        ? t.dietaryGlutenFree
                        : t.dietarySpicy}
                </li>
              ))}
            </ul>
          )}
          <p className="mt-1.5 max-w-[38ch] text-[0.9375rem] leading-normal rtl:leading-relaxed text-foreground-soft">
            {pickText(item.description, language)}
          </p>
          <div className="mt-auto flex flex-wrap items-center justify-between gap-1.5 pt-2">
            <strong className="money text-base font-semibold">{item.price === 0 ? t.included : formatTndPrice(item.price, language)}</strong>
            {orderingEnabled && (
              <Button
                variant="unstyled"
                className={cn(
                  "flex items-center justify-center min-h-11 min-w-11 gap-1 text-[0.9375rem] rounded-full font-medium",
                  item.available
                    ? "px-3 @min-[21rem]:px-4 bg-primary text-primary-foreground hover:bg-primary-strong"
                    : "text-muted-foreground disabled:opacity-100!",
                )}
                disabled={!item.available}
                onClick={() => onQuickAdd(item)}
                aria-label={`${item.available ? t.add : t.sold} ${pickText(item.name, language)}`}
              >
                {item.available ? (
                  <>
                    {t.add}
                    <Plus size={15} className="hidden @min-[23rem]:block" />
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
      </div>
    </article>
  );
}
