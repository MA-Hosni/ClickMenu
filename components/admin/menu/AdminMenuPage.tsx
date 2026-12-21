"use client";

import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import CategoriesPage from "../categories/CategoriesPage";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Category, MenuItem } from "../../../lib/types";
import { useAdmin } from "../../../features/admin/AdminProvider";
import EditorExit from "./EditorExit";
import MenuItemEditor from "./MenuItemEditor";
import MenuItemList from "./MenuItemList";
import type { PhotoDraft } from "../../../features/admin/photo-draft";
import TndPriceReview from "./TndPriceReview";

const newId = () => crypto.randomUUID().replaceAll("-", "");

export default function AdminMenuPage({ categoriesFirst = false }: { categoriesFirst?: boolean }) {
  const { user, loading } = useAdmin();
  if (loading || !user) return null;
  return <MenuWorkspace categoriesFirst={categoriesFirst} />;
}

function MenuWorkspace({ categoriesFirst }: { categoriesFirst: boolean }) {
  const {
    user,
    catalog,
    saved,
    saving,
    saveUncertain,
    pendingAvailability,
    markAvailabilityEdit,
    uiLanguage,
    t,
    updateCatalog,
    clearNotice,
    priceDrafts,
    photoDrafts,
    setPhotoDraft,
    restoreDishPrices,
  } = useAdmin();
  // An unpublished dish brought into Menu is already a retained draft.
  // A new dish created here remains removable until publication or navigation.
  const [entryIds] = useState(() => new Set(catalog.items.map(item => item.id)));
  const [category, setFilter] = useState<Category | "all">("all");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<{
    id: string;
    original: MenuItem | null;
    revision: number;
    openedDuringSave?: boolean;
    availabilityEdited?: boolean;
    photo?: PhotoDraft;
    prices: ReadonlyMap<string, string>;
  } | null>(null);
  const selected = user ? catalog.items.find((item) => item.id === editing?.id) : undefined;
  const [tab, setTab] = useState(categoriesFirst ? "categories" : "products");
  const filter = catalog.categories.some((entry) => entry.id === category) ? category : "all";
  const products = useRef<HTMLDivElement>(null);
  const previous = useRef<string | undefined>(undefined);
  const copy = t.menuWorkspace;
  const selectedId = selected?.id;
  useLayoutEffect(() => {
    const id = previous.current;
    previous.current = selectedId;
    const panel = products.current;
    if (!panel) return;
    if (selectedId) {
      window.scrollTo(0, 0);
      panel.querySelector<HTMLButtonElement>("[data-done]")?.focus({ preventScroll: true });
    } else if (id) {
      const target = panel.querySelector<HTMLButtonElement>(`[data-edit="${CSS.escape(id)}"]`);
      (target ?? panel.querySelector<HTMLInputElement>("input[type=search]"))?.focus();
    }
  }, [selectedId]);
  const items = useMemo(
    () =>
      catalog.items.filter(
        (item) =>
          (filter === "all" || item.category === filter) &&
          Object.values(item.name).some((name) =>
            name.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
          ),
      ),
    [catalog.items, filter, search],
  );

  function addItem() {
    if (catalog.categories.length === 0 || catalog.items.length >= 100) return;
    const item: MenuItem = {
      id: newId(),
      category: filter === "all" ? catalog.categories[0].id : filter,
      name: { en: "", fr: "", ar: "", [uiLanguage]: t.newDish },
      description: { en: "", fr: "", ar: "" },
      price: 0,
      image: null,
      tags: [],
      dietaryFlags: [],
      available: true,
      options: [],
    };
    updateCatalog((current) => ({ ...current, items: [...current.items, item] }));
    setDiscarded(false);
    setEditing({ id: item.id, original: null, revision: saved.revision, prices: new Map() });
    clearNotice();
  }

  // Category deletion and Discard must use the same snapshot, even across a save.
  const savedItem = editing && saved.items.find((item) => item.id === editing.id);
  const restoreOpeningDraft = editing && (savedItem || entryIds.has(editing.id)) &&
    (saved.revision === editing.revision ||
      (editing.openedDuringSave && saved.revision === editing.revision + 1));
  const restoreItem = restoreOpeningDraft ? editing.original : savedItem;
  const missingCategory = !!restoreItem && !catalog.categories.some(entry => entry.id === restoreItem.category);

  const [discarded, setDiscarded] = useState(false);
  function discardDish() {
    if (!editing || missingCategory) return;
    const { id } = editing;
    if (editing.availabilityEdited !== undefined) markAvailabilityEdit(id, editing.availabilityEdited);
    const openingPhoto = restoreOpeningDraft ? editing.photo : undefined;
    let original = restoreItem;
    // Keep the opening draft's other fields, photos and price inputs on discard.
    if (
      original &&
      savedItem &&
      editing.availabilityEdited === false &&
      saved.revision === editing.revision + 1
    )
      original = { ...original, available: savedItem.available };
    if (original && openingPhoto?.committedImageId) {
      original = { ...original, image: { kind: "uploaded", imageId: openingPhoto.committedImageId } };
    }
    updateCatalog((current) => ({
      ...current,
      items: original
        ? current.items.map((item) => (item.id === id ? original : item))
        : current.items.filter((item) => item.id !== id),
    }));
    setPhotoDraft(id, openingPhoto?.committedImageId ? undefined : openingPhoto);
    restoreDishPrices(id, restoreOpeningDraft ? editing.prices : new Map());
    setDiscarded(true);
    setEditing(null);
  }

  const [outside, setOutside] = useState(false);
  function finish() {
    setOutside(Boolean(selected && !items.includes(selected)));
    setEditing(null);
  }

  return (
    <Tabs
      value={tab}
      onValueChange={(value) => setTab(String(value))}
      className="min-w-0 [overflow-wrap:anywhere] pb-[env(safe-area-inset-bottom)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-2 border-b border-admin-line">
        <TabsList aria-label={t.navMenu} className="flex flex-wrap gap-x-4">
          {(["products", "categories"] as const).map((value) => (
            <TabsTrigger
              key={value}
              value={value}
              className="min-h-11 border-b-2 border-transparent text-sm font-semibold text-admin-muted data-active:border-admin-accent data-active:text-admin-accent"
            >
              {copy[value]}
            </TabsTrigger>
          ))}
        </TabsList>
        {tab === "products" && !selected && user && (
          <Button
            type="button"
            variant="unstyled"
            onClick={addItem}
            disabled={!catalog.categories.length || catalog.items.length >= 100}
            className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-admin-accent disabled:text-admin-muted"
          >
            <Plus size={17} aria-hidden /> {t.addDish}
          </Button>
        )}
      </div>
      <div hidden={tab === "products" && Boolean(selected)}>
        {!saveUncertain && <TndPriceReview />}
      </div>
      <TabsContent value="products" keepMounted ref={products}>
        {!selected && discarded && <p role="status" className="my-3 text-sm text-admin-muted">{t.discardedDish}</p>}
        {selected && editing ? (
          <MenuItemEditor removesDish={!restoreItem} key={selected.id} item={selected} onBack={finish} onDiscard={missingCategory ? undefined : discardDish} />
        ) : (
          <MenuItemList
            categories={catalog.categories}
            items={items}
            filter={filter}
            search={search}
            outside={outside}
            onFilterChange={(value) => {
              setOutside(false);
              setFilter(value);
            }}
            onSearchChange={(value) => {
              setOutside(false);
              setSearch(value);
            }}
            onShowAll={() => {
              setOutside(false);
              setSearch("");
              setFilter("all");
            }}
            onSelectItem={(id) => {
              const item = catalog.items.find((row) => row.id === id);
              if (!item) return;
              setOutside(false);
              setDiscarded(false);
              setEditing({
                id,
                original: item,
                revision: saved.revision,
                openedDuringSave: saving,
                availabilityEdited: pendingAvailability(id),
                photo: photoDrafts.get(id),
                prices: new Map([...priceDrafts].filter(([key]) => key === id || key.startsWith(id + "/"))),
              });
            }}
          />
        )}
      </TabsContent>
      {editing && selected && <EditorExit removesDish={!restoreItem} onDiscard={missingCategory ? undefined : discardDish} />}
      <TabsContent value="categories">
        <CategoriesPage protectedCategory={restoreItem?.category ?? (editing?.openedDuringSave ? editing.original?.category : undefined)} />
      </TabsContent>
    </Tabs>
  );
}
