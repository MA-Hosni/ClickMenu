import type { Catalog } from "../../lib/types";

export function publicRestaurantName(revision: number, name?: string | null): string {
  // The original migration seeded a demo name at revision zero.
  return (revision > 0 && name?.trim()) || "ClickMenu";
}

/** Blank ClickMenu catalog used for initial setup and public empty states. */
export function createEmptyCatalog(): Catalog {
  return {
    settings: {
      name: publicRestaurantName(0),
      tagline: "",
      description: "",
      address: "",
      hours: "",
      publicUrl: "",
    },
    categories: [],
    items: [],
    revision: 0,
  };
}
