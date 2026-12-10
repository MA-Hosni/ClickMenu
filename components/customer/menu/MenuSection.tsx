"use client";

import { Button } from "@/components/ui/button";

import { useEffect, useMemo, useState } from "react";
import { Clock3, Search, Utensils } from "lucide-react";
import { cn } from "cn";
import type { Catalog, Category, Language, MenuItem } from "../../../lib/types";
import { pickText } from "../../../lib/text";
import { copy } from "../../../features/storefront/i18n/copy";
import { hasDietaryFlag } from "../../../lib/dietary";
import MenuCategoryNavigation from "./MenuCategoryNavigation";
import MenuItemCard from "./MenuItemCard";
import MenuItemDetails from "./MenuItemDetails";
import MenuSearch from "./MenuSearch";

export default function MenuSection({
  catalog,
  language,
  menuOnly,
  loading,
  error,
  orderTable,
  orderingEnabled = true,
  dineInMode = false,
  onRetry,
  onAddToCart,
}: {
  catalog: Catalog;
  language: Language;
  menuOnly: boolean;
  loading: boolean;
  error: string;
  orderTable: string;
  orderingEnabled?: boolean;
  dineInMode?: boolean;
  onRetry: () => void;
  onAddToCart: (item: MenuItem, options: string[], quantity: number) => void;
}) {
  const t = copy[language];
  const [category, setCategory] = useState<Category | "all">("all");
  const [search, setSearch] = useState("");
  const [vegetarian, setVegetarian] = useState(false);
  const [selected, setSelected] = useState<MenuItem | null>(null);
  const [options, setOptions] = useState<string[]>([]);
  const [quantity, setQuantity] = useState(1);
  const menuCategories = useMemo(
    () =>
      catalog.categories.filter((entry) =>
        catalog.items.some((item) => item.category === entry.id),
      ),
    [catalog.categories, catalog.items],
  );
  const filtered = useMemo(
    () =>
      catalog.items.filter(
        (item) =>
          (category === "all" || item.category === category) &&
          (!vegetarian || hasDietaryFlag(item, "vegetarian")) &&
          `${pickText(item.name, language)} ${pickText(item.description, language)} ${pickText(item.name, "en")}`
            .toLocaleLowerCase()
            .includes(search.trim().toLocaleLowerCase()),
      ),
    [catalog.items, category, language, search, vegetarian],
  );

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const root = document.documentElement;
    root.classList.add("motion-ok");
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          if (entry.isIntersecting) {
            entry.target.classList.add("is-in");
            observer.unobserve(entry.target);
          }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    document
      .querySelectorAll("[data-reveal]:not(.is-in)")
      .forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [loading, category, search, vegetarian, language]);

  function selectItem(item: MenuItem) {
    setSelected(item);
    setQuantity(1);
    setOptions([]);
  }

  function addItem(item: MenuItem, selectedOptions: string[], count: number) {
    onAddToCart(item, selectedOptions, count);
    setSelected(null);
  }

  function quickAdd(item: MenuItem) {
    if (!orderingEnabled) return;
    if (item.options.length) return selectItem(item);
    onAddToCart(item, [], 1);
  }

  return (
    <section
      id="menu"
      className={cn(
        "w-[min(1320px,88%)] mx-auto pt-13.5 pb-15 scroll-mt-5 [@media(max-width:1100px)]:w-[90%] [@media(max-width:760px)]:pt-6.25 [@media(max-width:760px)]:pb-5",
        menuOnly && "pt-10 [@media(max-width:760px)]:pt-7.5",
      )}
      aria-labelledby="menu-title"
    >
      <div
        className="flex items-end justify-between gap-7.5 mb-8 [@media(max-width:760px)]:block [@media(max-width:760px)]:mb-5.5"
        data-reveal
      >
        <div>
          {menuOnly ? (
            <h1
              id="menu-title"
              className="text-[clamp(3.5rem,7vw,6.5rem)] leading-none [@media(max-width:760px)]:max-w-90"
            >
              {t.menu}
            </h1>
          ) : (
            <h2
              id="menu-title"
              className="text-[clamp(2.5rem,4.1vw,3.75rem)] leading-none [@media(max-width:760px)]:text-[2.625rem] [@media(max-width:760px)]:max-w-90"
            >
              {t.fresh}
            </h2>
          )}
          <p className="mt-4 text-[1rem] [@media(max-width:760px)]:mt-3.5">
            {menuOnly
            ? (dineInMode ? t.dineMenuHowTo : t.menuHowTo).replace(
                  "{restaurant}",
                  catalog.settings.name || "The Hood",
                )
              : t.menuIntro}
          </p>
        </div>
        {catalog.settings.hours && (
          <span className="flex items-center gap-1.75 text-[0.8125rem] whitespace-nowrap mb-1 [@media(max-width:760px)]:mt-3.75">
            <Clock3 size={17} />
            {catalog.settings.hours}
          </span>
        )}
      </div>
      {orderTable && (
        <p className="flex items-center gap-2 bg-primary-tint px-4 py-3 text-[1rem] m-0 mb-5">
          <Utensils size={17} />
          {t.tableLabel} <strong>{orderTable}</strong>
        </p>
      )}
      <div className="mb-8 [@media(max-width:760px)]:mb-5">
        <MenuCategoryNavigation
          categories={[
            { id: "all", label: t.all },
            ...menuCategories.map((entry) => ({
              id: entry.id,
              label: pickText(entry.name, language),
            })),
          ]}
          activeCategory={category}
          label={t.menu}
          onSelect={(id) => setCategory(id)}
        />
        <MenuSearch
          search={search}
          vegetarian={vegetarian}
          searchLabel={t.search}
          vegetarianLabel={t.veg}
          onSearchChange={setSearch}
          onVegetarianChange={() => setVegetarian((current) => !current)}
        />
      </div>
      {loading ? (
        <div
          className="grid grid-cols-2 gap-x-15 gap-y-9 [@media(max-width:1100px)]:gap-x-8 [@media(max-width:760px)]:grid-cols-1 [@media(max-width:760px)]:gap-y-3.75"
          role="status"
          aria-busy="true"
        >
          <span className="sr-only">{t.menuLoading}</span>
          {[0, 1, 2, 3].map((number) => (
            <div
              className="flex gap-5 min-w-0 py-2.5 [@media(max-width:1100px)]:gap-3.5 [@media(max-width:760px)]:gap-4.25 [@media(max-width:350px)]:gap-3! [@media(max-width:760px)]:min-h-35 motion-safe:animate-[skeleton-pulse_1.4s_ease-in-out_infinite_alternate]"
              key={number}
              aria-hidden="true"
            >
              <span className="flex-none w-45 h-45 bg-card [@media(max-width:1100px)]:w-35 [@media(max-width:1100px)]:h-35 [@media(max-width:760px)]:w-28 [@media(max-width:760px)]:h-28" />
              <span className="grid gap-2.5 flex-1 content-start pt-1.5">
                <span className="block h-4.5 w-[60%] bg-card" />
                <span className="block h-3.5 bg-card" />
                <span className="block h-3.5 w-[40%] bg-card" />
              </span>
            </div>
          ))}
        </div>
      ) : error ? (
        <div
          className="flex min-h-67.5 flex-col items-center justify-center gap-5 text-center"
          role="alert"
        >
          <h3 className="font-serif text-[1.75rem]">{t.error}</h3>
          <p>{t.errorHelp}</p>
          <Button variant="unstyled"
            className={cn(
              "inline-flex items-center justify-center gap-6 min-h-12.5 px-6 py-3.25 text-[0.9375rem] font-medium rounded-[30px] border border-transparent [transition:transform_var(--dur-quick)_var(--ease-out),background-color_150ms_ease,color_150ms_ease] active:scale-[0.97] active:translate-y-0 motion-reduce:active:scale-none motion-reduce:active:translate-y-0",
              "bg-primary text-primary-foreground hover:not-disabled:bg-primary-strong",
            )}
            onClick={onRetry}
          >
            {t.retry}
          </Button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex min-h-67.5 flex-col items-center justify-center gap-5 text-center">
          <Search size={30} />
          <h3 className="font-serif text-[1.75rem]">{t.noResults}</h3>
          <Button variant="unstyled"
            className="inline-flex items-center gap-3.75 min-h-11 bg-transparent border-0 px-0 py-1.75 text-[0.9375rem] underline underline-offset-[5px] hover:text-link-hover"
            onClick={() => {
              setSearch("");
              setVegetarian(false);
              setCategory("all");
            }}
          >
            {t.clear}
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-x-15 gap-y-9 [@media(max-width:1100px)]:gap-x-8 [@media(max-width:760px)]:grid-cols-1 [@media(max-width:760px)]:gap-y-3.75">
          {filtered.map((item, index) => (
            <MenuItemCard
              key={item.id}
              item={item}
              language={language}
              headingLevel={menuOnly ? "h2" : "h3"}
              index={index}
              onSelect={selectItem}
              onQuickAdd={quickAdd}
              orderingEnabled={orderingEnabled}
              canInspectUnavailable={!dineInMode}
            />
          ))}
        </div>
      )}
      <p className="mt-10.5 text-[0.8125rem] text-muted-foreground [@media(max-width:760px)]:mt-6.5 [@media(max-width:760px)]:leading-[1.7]">
        {language === "fr"
          ? "Des allergies ? Indiquez-les dans votre commande et demandez confirmation au café."
          : language === "ar"
            ? "لديك حساسية؟ اذكرها في طلبك واطلب التأكيد من المقهى."
            : "Food allergies? Include them in your order and check with the café before eating."}
      </p>
      <MenuItemDetails
        item={selected}
        language={language}
        options={options}
        quantity={quantity}
        onClose={() => setSelected(null)}
        onOptionsChange={setOptions}
        onQuantityChange={setQuantity}
        onAdd={() => {
          if (selected) addItem(selected, options, quantity);
        }}
        orderingEnabled={orderingEnabled}
      />
    </section>
  );
}
