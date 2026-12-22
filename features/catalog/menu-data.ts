import type { Catalog } from "../../lib/types";

/** Blank ClickMenu catalog used for initial setup and public empty states. */
export function createEmptyCatalog(): Catalog {
  return {
    settings: {
      name: "ClickMenu",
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
