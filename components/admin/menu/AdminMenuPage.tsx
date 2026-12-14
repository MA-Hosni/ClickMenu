"use client";

import { useMemo, useState } from "react";
import type { Category, MenuItem } from "../../../lib/types";
import { useAdmin } from "../../../features/admin/AdminProvider";
import MenuItemEditor from "./MenuItemEditor";
import MenuItemList from "./MenuItemList";
import type { PhotoDraft } from "../../../features/admin/photo-draft";
import TndPriceReview from "./TndPriceReview";

const newId = () => crypto.randomUUID().replaceAll("-", "");

export default function AdminMenuPage() {
  const { user } = useAdmin();
  return <MenuWorkspace key={user ? "admin" : "guest"} />;
}

function MenuWorkspace() {
  const { user, catalog, saved, saving, pendingAvailability, markAvailabilityEdit, uiLanguage, t, updateCatalog, clearNotice, priceDrafts, photoDrafts, setPhotoDraft, restoreDishPrices } = useAdmin();
  const [filter, setFilter] = useState<Category | "all">("all");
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
  const selected = user
    ? catalog.items.find((item) => item.id === editing?.id)
    : undefined;
  const items = useMemo(
    () => catalog.items.filter((item) =>
      (filter === "all" || item.category === filter) &&
      Object.values(item.name).some((name) => name.toLocaleLowerCase().includes(search.toLocaleLowerCase()))),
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
    setEditing({ id: item.id, original: null, revision: saved.revision, prices: new Map() });
    clearNotice();
  }

  function discardDish() {
    if (!editing) return;
    const { id } = editing;
    if (editing.availabilityEdited !== undefined)
      markAvailabilityEdit(id, editing.availabilityEdited);
    const savedItem = saved.items.find((item) => item.id === id);
    // A pending save can advance the revision after a newer draft was reopened.
    const restoreOpeningDraft = savedItem !== undefined && (
      saved.revision === editing.revision ||
      (editing.openedDuringSave && saved.revision === editing.revision + 1)
    );
    const openingPhoto = restoreOpeningDraft ? editing.photo : undefined;
    let original = restoreOpeningDraft ? editing.original : savedItem;
    // Keep the opening draft's other fields, photos and price inputs on discard.
    if (original && savedItem && editing.availabilityEdited === false && saved.revision === editing.revision + 1)
      original = { ...original, available: savedItem.available };
    if (original && openingPhoto?.committedImageId) {
      original = { ...original, image: { kind: "uploaded", imageId: openingPhoto.committedImageId } };
    }
    updateCatalog((current) => ({
      ...current,
      items: original
        ? current.items.map((item) => item.id === id ? original : item)
        : current.items.filter((item) => item.id !== id),
    }));
    setPhotoDraft(id, openingPhoto?.committedImageId ? undefined : openingPhoto);
    restoreDishPrices(id, restoreOpeningDraft ? editing.prices : new Map());
    setEditing(null);
  }

  return (
    <>
      <div hidden={Boolean(selected)}><TndPriceReview /></div>
      {selected && editing ? (
        <MenuItemEditor
          key={selected.id}
          item={selected}
          onBack={() => setEditing(null)}
          onDiscard={discardDish}
        />
      ) : (
        <MenuItemList
          categories={catalog.categories}
          items={items}
          filter={filter}
          search={search}
          onFilterChange={setFilter}
          onSearchChange={setSearch}
          onShowAll={() => {
            setSearch("");
            setFilter("all");
          }}
          onAddItem={addItem}
          onSelectItem={(id) => {
            const item = catalog.items.find((row) => row.id === id);
            if (!item) return;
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
    </>
  );
}
