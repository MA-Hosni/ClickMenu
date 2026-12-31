"use client";

import { menuEligibility } from "@/features/loyalty/quote";
import type { Award } from "@/features/loyalty/wallet";
import { rewards } from "@/features/storefront/i18n/rewards";
import { Button } from "@/components/ui/button";

import { useEffect, useMemo, useRef, useState } from "react";
import { Clock3, Search, Utensils } from "lucide-react";
import { cn } from "cn";
import type { Catalog, Category, Language, MenuItem } from "../../../lib/types";
import { pickText } from "../../../lib/text";
import { copy } from "../../../features/storefront/i18n/copy";
import { hasPlantBasedFlag } from "../../../lib/dietary";
import MenuCategoryNavigation from "./MenuCategoryNavigation";
import MenuItemCard from "./MenuItemCard";
import MenuItemDetails from "./MenuItemDetails";
import MenuSearch from "./MenuSearch";
import OpeningHours from "../restaurant/OpeningHours";

export default function MenuSection({
  awards = [],
  catalog,
  language,
  menuOnly,
  loading,
  error,
  orderTable,
  notice,
  orderingEnabled = true,
  dineInMode = false,
  onRetry,
  onAddToCart,
}: {
  awards?: Award[];
  catalog: Catalog;
  language: Language;
  menuOnly: boolean;
  loading: boolean;
  error: string;
  orderTable: string;
  notice?: string;
  orderingEnabled?: boolean;
  dineInMode?: boolean;
  onRetry: () => void;
  onAddToCart: (item: MenuItem, options: string[], quantity: number) => void;
}) {
  const t = copy[language];
  const [active,setActive] = useState("");
  const offers = awards.filter(r=>r.value===null && ["available","restored"].includes(r.state));
  const selectedReward = offers.find(r=>r.id===active);
  const labels = rewards[language];
  const filterStart = useRef<HTMLDivElement>(null);
  const toolbar = useRef<HTMLDivElement>(null);
  const results = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const bar = toolbar.current!;
    const section = bar.closest("section")!;
    const viewport = window.visualViewport;
    const header = document.querySelector<HTMLElement>("[data-restaurant-header]");
    const html = document.documentElement;
    let previousInset = 0;
    function measure() {
      const height = bar.offsetHeight;
      // Leave room for dishes and the cart on short, zoomed or keyboard-sized screens.
      const available = viewport?.height ?? innerHeight;
      const headerHeight = header?.offsetHeight ?? 0;
      const offset = headerHeight <= available * 0.32 ? headerHeight : 0;
      if (header) header.style.position = offset ? "sticky" : "static";
      html.style.setProperty("--restaurant-offset", offset + "px");
      const pin = height + offset < available * 0.45;
      const wasPinned = bar.classList.contains("sticky");
      bar.classList.toggle("sticky", pin);
      const focused = document.activeElement;
      if (wasPinned && !pin && focused && bar.contains(focused))
        focused.scrollIntoView({ block: "nearest", behavior: "instant" });
      const pinnedHeight = pin ? height : 0;
      const inset = offset + pinnedHeight;
      section.style.setProperty("--menu-offset", (pinnedHeight + 8) + "px");
      if (inset > previousInset && focused && results.current?.contains(focused)) {
        // The dish can be entirely behind the header, above the pinned toolbar.
        const control = focused.getBoundingClientRect();
        const bottom = pin ? bar.getBoundingClientRect().bottom : offset;
        if (control.bottom > 0 && control.top < bottom)
          focused.scrollIntoView({ block: "start", behavior: "instant" });
      }
      previousInset = inset;
    }
    const observer = new ResizeObserver(measure);
    if (header) observer.observe(header, { box: "border-box" });
    observer.observe(bar, { box: "border-box" });
    viewport?.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      html.style.removeProperty("--restaurant-offset");
      header?.style.removeProperty("position");
      viewport?.removeEventListener("resize", measure);
    };
  }, []);

  function showResults() {
    const anchor = filterStart.current;
    const bar = toolbar.current;
    if (anchor && bar && anchor.getBoundingClientRect().top < bar.getBoundingClientRect().top - 1)
      anchor.scrollIntoView({ block: "start", behavior: "instant" });
  }
  const firstCategoryRef = useRef<HTMLButtonElement>(null);
  const [category, setCategory] = useState<Category | "all">("all");
  const [search, setSearch] = useState("");
  const [vegetarian, setVegetarian] = useState(false);
  const added = useRef(false);
  const [selected, setSelected] = useState<MenuItem | null>(null);
  const [options, setOptions] = useState<string[]>([]);
  const [quantity, setQuantity] = useState(1);
  const menuCategories = useMemo(() => {
    const populated = new Set(catalog.items.map((item) => item.category));
    return [
      { id: "all", label: t.all },
      ...catalog.categories
        .filter((entry) => populated.has(entry.id))
        .map((entry) => ({ id: entry.id, label: pickText(entry.name, language) })),
    ];
  }, [catalog.categories, catalog.items, language, t.all]);
  const query = search.trim().toLocaleLowerCase();
  const filtered = useMemo(
    () =>
      catalog.items.filter(
        (item) =>
          (category === "all" || item.category === category) &&
          (!vegetarian || hasPlantBasedFlag(item)) &&
          `${pickText(item.name, language)} ${pickText(item.description, language)} ${pickText(item.name, "en")}`
            .toLocaleLowerCase()
            .includes(query),
      ),
    [catalog.items, category, language, query, vegetarian],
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
    document.querySelectorAll("[data-reveal]:not(.is-in)").forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [loading, language]);

  function selectItem(item: MenuItem) {
    added.current = false;
    setSelected(item);
    setQuantity(1);
    setOptions([]);
  }

  function addItem(item: MenuItem, selectedOptions: string[], count: number) {
    if (added.current) return;
    added.current = true;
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
        "w-[min(1320px,90%)] mx-auto pb-12 scroll-mt-5 [overflow-wrap:anywhere]",
        menuOnly ? "pt-1 md:pt-4" : "pt-8",
      )}
      aria-labelledby="menu-title"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 mb-3">
        {menuOnly ? (
          <h1 id="menu-title" className="text-[clamp(2.35rem,5vw,4rem)] leading-tight">
            {t.menu}
          </h1>
        ) : (
          <h2 id="menu-title" className="text-[clamp(2.5rem,4.1vw,3.75rem)] leading-tight">
            {t.fresh}
          </h2>
        )}
        {catalog.settings.hours && (
          <a href="#visit" className="inline-flex items-center min-h-11 gap-2 text-sm hover:underline">
            <Clock3 size={16} />
            <OpeningHours hours={catalog.settings.hours} />
          </a>
        )}
      </div>
      {orderTable ? (
        <div className="bg-primary-tint rounded-md px-3 py-2 text-[0.9375rem] leading-relaxed">
          <p className="flex items-center gap-2">
            <Utensils size={16} className="shrink-0" />
            <span>
              {t.tableLabel}{" "}
              <strong>
                <bdi>{orderTable}</bdi>
              </strong>
            </span>
          </p>
          {notice && (
            <p role="status" className="mt-1">
              {notice}
            </p>
          )}
        </div>
      ) : (
        <p>{menuOnly ? t.menuHowTo : t.menuIntro}</p>
      )}
      <div ref={filterStart} aria-hidden="true" />
      <div ref={toolbar} className="top-[var(--restaurant-offset,0px)] z-5 grid grid-cols-1 gap-2 bg-background pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 md:pb-5 print:static">
        {offers.length>0 && <div className="flex flex-wrap items-center gap-2">
          {offers.map(r=><Button variant="unstyled" key={r.id} type="button" aria-pressed={active===r.id}
            onClick={()=>setActive(active===r.id ? "" : r.id)}
            className="min-h-11 rounded-full border px-4 text-sm aria-pressed:bg-primary aria-pressed:text-primary-foreground">
            {labels.choose} · {r.labels?.[language] ?? labels[r.origin]}
          </Button>)}
        </div>}
        <MenuCategoryNavigation
          firstCategoryRef={firstCategoryRef}
          categories={menuCategories}
          activeCategory={category}
          label={t.menu}
          moreLabel={t.moreCategories}
          firstLabel={t.firstCategory}
          onSelect={(id) => { showResults(); setCategory(id); }}
        />
        <MenuSearch
          search={search}
          vegetarian={vegetarian}
          searchLabel={t.search}
          clearLabel={t.clearSearch}
          vegetarianLabel={t.veg}
          onSearchChange={(value) => { showResults(); setSearch(value); }}
          onVegetarianChange={() => { showResults(); setVegetarian((current) => !current); }}
        />
      </div>
      {loading ? (
        <div
          className="grid grid-cols-1 md:grid-cols-2 gap-x-8 xl:gap-x-14 gap-y-5 md:gap-y-8"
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
        <div className="flex min-h-67.5 flex-col items-center justify-center gap-5 text-center" role="alert">
          <h3 className="font-serif text-[1.75rem]">{t.error}</h3>
          <p>{t.errorHelp}</p>
          <Button
            variant="unstyled"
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
          <h3 className="font-serif text-[1.75rem]" role="status">
            {t.noResults}
          </h3>
          <Button
            variant="unstyled"
            className="inline-flex items-center gap-3.75 min-h-11 bg-transparent border-0 px-0 py-1.75 text-[0.9375rem] underline underline-offset-[5px] hover:text-link-hover"
            onClick={() => {
              showResults();
              setSearch("");
              setVegetarian(false);
              setCategory("all");
              firstCategoryRef.current?.focus({ preventScroll: true });
            }}
          >
            {t.clear}
          </Button>
        </div>
      ) : (
        <div
          ref={results}
          className="grid grid-cols-1 [&_button]:scroll-mt-[var(--menu-offset)] md:grid-cols-2 gap-x-8 xl:gap-x-14 gap-y-5 md:gap-y-8"
          onFocusCapture={({ target }) => {
            // Native Tab can leave an already onscreen control behind a sticky sibling.
            const bar = toolbar.current;
            if (bar?.classList.contains("sticky") &&
                target.getBoundingClientRect().top < bar.getBoundingClientRect().bottom)
              target.scrollIntoView({ block: "start", behavior: "instant" });
          }}
        >
          {filtered.map((item, index) => (
            <MenuItemCard
              eligible={selectedReward && menuEligibility(item, selectedReward)}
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
