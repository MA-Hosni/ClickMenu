import { parseMajorUnits } from "../../lib/money";
import type { Catalog } from "../../lib/types";

export function priceDraftKey(itemId: string, optionId?: string) {
  // Catalog IDs contain only letters, digits, hyphens and underscores.
  return optionId === undefined ? itemId : `${itemId}/${optionId}`;
}

export function parsePriceDraft(text: string) {
  if (!text.trim()) return { error: "priceRequired" } as const;
  if (/^\d+\.\d{4,}$/u.test(text.trim())) return { error: "pricePrecision" } as const;
  const price = parseMajorUnits(text);
  if (price === null || price > 1_000_000) return { error: "priceInvalid" } as const;
  return { price } as const;
}

export function firstInvalidPrice(catalog: Catalog, drafts: ReadonlyMap<string, string>) {
  for (const item of catalog.items) {
    for (const key of [item.id, ...item.options.map(option => priceDraftKey(item.id, option.id))]) {
      const text = drafts.get(key);
      if (text === undefined) continue;
      const { error } = parsePriceDraft(text);
      if (error) return { item, key, error };
    }
  }
}
