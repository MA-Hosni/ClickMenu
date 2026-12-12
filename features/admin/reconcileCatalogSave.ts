import type { Catalog } from "../../lib/types";

/** Keep edits made after a save began while adopting the server revision. */
export function reconcileCatalogSave(
  currentDraft: Catalog,
  submittedDraft: Catalog,
  savedCatalog: Catalog,
  photos: ReadonlyMap<string, unknown> = new Map(),
  accepted: ReadonlySet<string> = new Set(photos.keys()),
): Catalog {
  if (accepted.size === photos.size && JSON.stringify(currentDraft) === JSON.stringify(submittedDraft))
    return savedCatalog;

  return {
    ...currentDraft,
    revision: savedCatalog.revision,
    items: currentDraft.items.map((item) => {
      if (!accepted.has(item.id)) return item;
      const submitted = submittedDraft.items.find((row) => row.id === item.id);
      const saved = savedCatalog.items.find((row) => row.id === item.id);
      return saved && submitted && JSON.stringify(submitted.image) === JSON.stringify(item.image)
        ? { ...item, image: saved.image }
        : item;
    }),
  };
}
