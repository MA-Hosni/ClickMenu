"use client";

import { Button } from "@/components/ui/button";

import { ChevronRight, Search } from "lucide-react";
import type { Category, Language, MenuCategory, MenuItem } from "../../../lib/types";
import { formatTndPrice } from "../../../lib/money";
import { pickText } from "../../../lib/text";
import { useAdmin } from "../../../features/admin/AdminProvider";
import { cn } from "cn";
import DishPhoto from "@/components/customer/shared/DishPhoto";
import AdminDishPhoto from "./AdminDishPhoto";
import { parsePriceDraft } from "../../../features/admin/price-draft";
import { Input } from "../../ui/input";

const label = (text: { en: string; fr: string; ar: string }, language: Language) => pickText(text, language);

export default function MenuItemList({
  categories,
  items,
  filter,
  search,
  onFilterChange,
  onSearchChange,
  onShowAll,
  outside,
  onSelectItem,
}: {
  categories: MenuCategory[];
  items: MenuItem[];
  filter: Category | "all";
  search: string;
  onFilterChange: (filter: Category | "all") => void;
  onSearchChange: (search: string) => void;
  onShowAll: () => void;
  outside: boolean;
  onSelectItem?: (id: string) => void;
}) {
  const {
    user,
    catalog,
    uiLanguage,
    t,
    updateCatalog,
    operationalReads,
    saving,
    saveUncertain,
    dirty,
    quickAvailability,
    priceDrafts,
    photoDrafts,
    clearNotice,
    conflict,
  } = useAdmin();
  function toggleAvailability(id: string) {
    clearNotice();
    updateCatalog((current) => ({
      ...current,
      items: current.items.map((item) => (item.id === id ? { ...item, available: !item.available } : item)),
    }));
  }

  const copy = t.menuWorkspace;
  const immediate = Boolean(operationalReads) && !dirty;
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 pb-1">
        <label className="relative min-w-0 flex-[2_1_8rem] sm:max-w-sm">
          <Search size={16} className="absolute start-3 top-3.5 text-admin-muted" aria-hidden />
          <Input
            type="search"
            aria-label={t.searchDishes}
            placeholder={t.findDish}
            className="h-11 w-full rounded-md border border-admin-control ps-9 text-base sm:text-sm"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </label>
        <select
          aria-label={t.filterCategories}
          value={filter}
          onChange={(e) => onFilterChange(e.target.value)}
          className="h-11 min-w-0 max-w-full flex-[1_1_7rem] rounded-md border border-admin-control bg-admin-surface px-2 text-sm sm:max-w-56"
        >
          <option value="all">{t.allDishes}</option>
          {categories.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {label(entry.name, uiLanguage)}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-wrap justify-between gap-x-3 pb-1 text-[0.8125rem] text-admin-muted">
        <span>{t.dishCount(items.length)}</span>
        <span id="availability-scope">{saveUncertain ? copy.paused : immediate ? copy.instant : copy.draft}</span>
      </div>
      {!categories.length && <p>{t.addCategoryBeforeDish}</p>}
      {catalog.items.length >= 100 && <p>{copy.limit}</p>}
      {outside && (
        <p role="status" className="py-2 text-admin-attention-ink">
          {copy.outside}
        </p>
      )}
      <ul className="@container divide-y divide-admin-row-line border-y border-admin-line">
        {items.map((item) => {
          const name = label(item.name, uiLanguage);
          const category = categories.find((entry) => entry.id === item.category);
          const raw = priceDrafts.get(item.id);
          const invalid = raw !== undefined && parsePriceDraft(raw).error;
          const photo = photoDrafts.get(item.id);
          const imageStyle =
            "size-16 rounded-md object-cover @min-[17rem]:max-sm:row-span-3 sm:size-[4.5rem] [&>span]:hidden";
          return (
            <li
              key={item.id}
              data-product={item.id}
              aria-labelledby={`name-${item.id}`}
              className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 pt-2.5 pb-1 sm:grid-cols-[auto_minmax(0,1fr)_auto_auto] sm:gap-x-5 sm:py-3"
            >
              {photo ? (
                <AdminDishPhoto file={photo.file} src={item.image} alt={name} className={imageStyle} />
              ) : (
                <DishPhoto src={item.image} alt={name} className={imageStyle} />
              )}
              <div className="min-w-0">
                <strong id={`name-${item.id}`} className="block text-[0.96875rem] font-semibold leading-snug">
                  <bdi>{name || t.newDish}</bdi>
                </strong>
                <span className="text-[0.8125rem] text-admin-muted">
                  {category && label(category.name, uiLanguage)}
                </span>
              </div>
              <div className="min-w-0 font-semibold @max-[17rem]:col-span-full sm:text-end">
                {invalid ? (
                  <span className="text-admin-error">{copy.invalid}</span>
                ) : (
                  <span className="money">{formatTndPrice(item.price, uiLanguage)}</span>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-x-2 @min-[17rem]:max-sm:col-start-2 @max-[17rem]:col-span-full sm:gap-x-4">
                <Button
                  variant="unstyled"
                  type="button"
                  aria-pressed={item.available}
                  aria-label={t.availabilityLabel(name, item.available, !!user)}
                  aria-describedby="availability-scope"
                  disabled={!user || saving || !!saveUncertain || (immediate && conflict)}
                  onClick={() =>
                    immediate ? void quickAvailability(item.id, !item.available) : toggleAvailability(item.id)
                  }
                  className={cn(
                    "inline-flex min-h-11 max-w-full items-center gap-2 text-start text-sm font-medium disabled:opacity-60 sm:w-32",
                    item.available ? "text-admin-on" : "text-admin-off",
                  )}
                >
                  <span
                    aria-hidden
                    className="flex h-5 w-9 shrink-0 items-center rounded-full border border-current px-0.5"
                  >
                    <span className={cn("size-3.5 rounded-full bg-current", item.available && "ms-auto")} />
                  </span>
                  {item.available ? t.available : t.soldOut}
                </Button>
                <Button
                  variant="unstyled"
                  type="button"
                  data-edit={item.id}
                  aria-describedby={`name-${item.id}`}
                  onClick={() => onSelectItem?.(item.id)}
                  disabled={!user}
                  className="inline-flex min-h-11 items-center justify-end gap-1 text-sm font-semibold text-admin-ink hover:underline sm:w-24"
                >
                  {t.edit} <ChevronRight size={16} className="rtl:rotate-180" aria-hidden />
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
      {!items.length && (
        <div role="status" className="py-6 text-center">
          <p>{catalog.items.length ? t.noMatches : copy.empty}</p>
          {!!catalog.items.length && (
            <Button type="button" variant="outline" className="mt-3" onClick={onShowAll}>
              {t.showAll}
            </Button>
          )}
        </div>
      )}
    </>
  );
}
