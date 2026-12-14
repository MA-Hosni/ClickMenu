"use client";

import { Button } from "@/components/ui/button";

import { ChevronRight, Plus, Search } from "lucide-react";
import type { Category, Language, MenuCategory, MenuItem } from "../../../lib/types";
import { formatTndPrice } from "../../../lib/money";
import { pickText } from "../../../lib/text";
import { useAdmin } from "../../../features/admin/AdminProvider";
import { cn } from "cn";
import DishPhoto from "@/components/customer/shared/DishPhoto";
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
  onAddItem,
  onSelectItem,
}: {
  categories: MenuCategory[];
  items: MenuItem[];
  filter: Category | "all";
  search: string;
  onFilterChange: (filter: Category | "all") => void;
  onSearchChange: (search: string) => void;
  onShowAll: () => void;
  onAddItem?: () => void;
  onSelectItem?: (id: string) => void;
}) {
  const { user, catalog, uiLanguage, t, updateCatalog, operationalReads, saving, dirty, quickAvailability } = useAdmin();
  function toggleAvailability(id: string) {
    updateCatalog((current) => ({
      ...current,
      items: current.items.map((item) => item.id === id ? { ...item, available: !item.available } : item),
    }));
  }

  return (
                  <>
                    {operationalReads && !dirty && <p className="text-sm text-admin-muted">{t.availabilityReview}</p>}
                    <div
                      className="flex gap-6.5 border-b border-admin-line overflow-x-auto scrollbar-thin [@media(max-width:640px)]:gap-5.5"
                      aria-label={t.filterCategories}
                    >
                      <Button variant="unstyled"
                        type="button"
                        className={cn(
                          "text-admin-muted bg-none border-0 border-b-2 border-b-transparent p-[10px_0_13px] whitespace-nowrap text-[0.8125rem] [@media(max-width:640px)]:min-h-11",
                          filter === "all" && "border-b-admin-accent text-admin-ink",
                        )}
                        onClick={() => onFilterChange("all")}
                      >
                        {t.allDishes}
                      </Button>
                      {categories.map((category) => (
                        <Button variant="unstyled"
                          type="button"
                          key={category.id}
                          className={cn(
                            "text-admin-muted bg-none border-0 border-b-2 border-b-transparent p-[10px_0_13px] whitespace-nowrap text-[0.8125rem] [@media(max-width:640px)]:min-h-11",
                            filter === category.id &&
                              "border-b-admin-accent text-admin-ink",
                          )}
                          onClick={() => onFilterChange(category.id)}
                        >
                          {label(category.name, uiLanguage)}
                        </Button>
                      ))}
                    </div>
                    <div className="mt-6 mb-3 flex items-center justify-between gap-5 [@media(max-width:640px)]:gap-3 [@media(max-width:640px)]:mt-5">
                      <label className="border border-admin-control rounded-[6px] flex items-center gap-2 p-[0_10px] max-w-75 w-full h-9 text-admin-muted focus-within:outline-2 focus-within:outline-admin-accent focus-within:outline-offset-2 [@media(max-width:640px)]:h-11">
                        <Search size={17} />
                        <Input
                          className="w-full border-0 outline-0 bg-none text-[0.8125rem] text-admin-ink"
                          type="search"
                          aria-label={t.searchDishes}
                          placeholder={t.findDish}
                          value={search}
                          onChange={(e) => onSearchChange(e.target.value)}
                        />
                      </label>
                      <div className="flex items-center gap-5 [@media(max-width:640px)]:gap-2.5">
                        <span className="text-admin-muted text-[0.8125rem] whitespace-nowrap [@media(max-width:640px)]:hidden">
                          {t.dishCount(items.length)}
                        </span>
                        {user && categories.length === 0 && (
                          <p className="text-[0.8125rem] text-admin-muted leading-[1.65] my-4.5">
                            {t.addCategoryBeforeDish}
                          </p>
                        )}
                        {user && (
                          <Button variant="unstyled"
                            className="border border-admin-control rounded-[6px] min-h-9.5 inline-flex items-center justify-center gap-2 p-[8px_14px] text-[0.8125rem] font-medium whitespace-nowrap [transition:background-color_0.15s,color_0.15s] text-admin-ink bg-admin-surface hover:bg-admin-paper disabled:bg-admin-quiet-bg disabled:text-admin-quiet-ink [@media(max-width:640px)]:min-h-11"
                            type="button"
                            onClick={onAddItem}
                            disabled={categories.length === 0 || catalog.items.length >= 100}
                          >
                            <Plus size={16} />
                            {t.addDish}
                          </Button>
                        )}
                      </div>
                    </div>
                    <div>
                      <div className="grid grid-cols-[minmax(0,1fr)_120px_140px_62px] gap-6 items-center text-admin-muted text-[0.8125rem] p-[12px_0] [@media(max-width:1150px)]:grid-cols-[minmax(0,1fr)_95px_110px_48px] [@media(max-width:1150px)]:gap-4 [@media(max-width:640px)]:hidden">
                        <span>{t.columnDish}</span>
                        <span className="text-end">{t.columnPrice}</span>
                        <span>{t.columnAvailability}</span>
                        <span />
                      </div>
                      {items.length ? (
                        items.map((item) => (
                          <div
                            className="grid grid-cols-[minmax(0,1fr)_120px_140px_62px] gap-6 items-center p-[16px_0] border-b border-admin-row-line [@media(max-width:1150px)]:grid-cols-[minmax(0,1fr)_95px_110px_48px] [@media(max-width:1150px)]:gap-4 [@media(max-width:640px)]:grid-cols-[minmax(0,1fr)_87px] [@media(max-width:640px)]:gap-[3px_8px] [@media(max-width:640px)]:relative"
                            key={item.id}
                          >
                            <div className="flex items-center gap-3.5 min-w-0 [@media(max-width:640px)]:col-start-1 [@media(max-width:640px)]:row-[1/3] [@media(max-width:640px)]:gap-2.75">
                              <DishPhoto
                                src={item.image}
                                alt={label(item.name, uiLanguage)}
                                className="rounded-[6px] w-15 h-15 object-cover bg-admin-paper shrink-0 [&>svg]:w-5.5 [&>svg]:h-5.5 [&>span]:hidden [&.photo-fallback]:gap-0 [&.photo-fallback]:text-[0] [@media(max-width:640px)]:w-13.75 [@media(max-width:640px)]:h-16.25"
                              />
                              <div>
                                <strong className="block text-[0.875rem] font-medium [@media(max-width:640px)]:text-[0.8125rem]">
                                  {label(item.name, uiLanguage)}
                                </strong>
                                <span className="block text-[0.8125rem] text-admin-muted mt-1.25 [@media(max-width:640px)]:text-[0.6875rem]">
                                  {(() => {
                                    const section = categories.find(
                                      (c) => c.id === item.category,
                                    );
                                    return section
                                      ? label(section.name, uiLanguage)
                                      : "";
                                  })()}
                                </span>
                              </div>
                            </div>
                            <span className="text-end text-[0.8125rem] whitespace-nowrap tabular-nums [@media(max-width:640px)]:col-start-2 [@media(max-width:640px)]:row-start-1 [@media(max-width:640px)]:self-end">
                              {formatTndPrice(item.price, uiLanguage)}
                            </span>
                            <Button variant="unstyled"
                              type="button"
                              className={cn(
                                "border-0 bg-none p-[6px_0] flex items-center gap-1.75 text-[0.8125rem]! text-admin-ink text-start [@media(max-width:640px)]:col-start-2 [@media(max-width:640px)]:row-start-2 [@media(max-width:640px)]:text-[0.6875rem]! [@media(max-width:640px)]:justify-end [@media(max-width:640px)]:min-h-8 [@media(max-width:640px)]:gap-1.25",
                                !item.available && "text-admin-muted",
                              )}
                              aria-pressed={item.available}
                              aria-label={t.availabilityLabel(
                                label(item.name, uiLanguage),
                                item.available,
                                !!user,
                              )}
                              disabled={!user || (operationalReads !== null && saving)}
                              onClick={() => operationalReads && !dirty
                                ? void quickAvailability(item.id, !item.available)
                                : toggleAvailability(item.id)}
                            >
                              <span
                                className={cn(
                                  "size-1.5 bg-admin-on rounded-full",
                                  !item.available && "bg-admin-off",
                                )}
                              />
                              {item.available ? t.available : t.soldOut}
                            </Button>
                            {user ? (
                              <Button variant="unstyled"
                                className="flex items-center justify-end gap-0.75 bg-none border-0 text-[0.8125rem]! p-[8px_0] [@media(max-width:640px)]:col-start-1 [@media(max-width:640px)]:col-end-3 [@media(max-width:640px)]:row-start-3 [@media(max-width:640px)]:min-h-8.5 rtl:[&>svg.lucide-chevron-right]:-scale-x-100"
                                type="button"
                                onClick={() => onSelectItem?.(item.id)}
                              >
                                {t.edit} <ChevronRight size={14} />
                              </Button>
                            ) : (
                              <span className="text-[0.6875rem] text-admin-muted text-end [@media(max-width:640px)]:hidden">
                                {t.preview}
                              </span>
                            )}
                          </div>
                        ))
                      ) : (
                        <div className="p-[30px_0]">
                          <p className="mb-2.5">{t.noMatches}</p>
                          <Button variant="unstyled"
                            type="button"
                            className="inline-flex items-center gap-1.75 bg-none border-0 p-[8px_0] text-admin-ink text-[0.8125rem]! hover:underline"
                            onClick={() => {
                              onShowAll();
                            }}
                          >
                            {t.showAll}
                          </Button>
                        </div>
                      )}
                    </div>
                    {!user && (
                      <p className="text-[0.8125rem] text-admin-muted leading-[1.65] my-4.5">
                        {t.sampleNote}
                      </p>
                    )}
                  </>
  );
}
