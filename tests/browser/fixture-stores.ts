import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { discoveryCatalog } from "./discovery-catalog";
import { catalog } from "./fixture-catalog";

const tableHash = createHash("sha256").update(Buffer.from("A".repeat(43), "base64url")).digest("hex");

export function createRestaurantTableStore() {
  return {
    resolveActive(hash: string) {
      return hash === tableHash ? { label: "Synthetic table" } : null;
    },
  };
}

export async function readPublicCatalog() {
  const mode = (await cookies()).get("fixture-discovery")?.value;
  if (mode) return discoveryCatalog(mode);
  return {
    ...catalog,
    items: [...catalog.items, {
      ...catalog.items[0],
      id: "breakfast",
      name: { en: "Shakshuka", fr: "Chakchouka", ar: "شكشوكة" },
      price: 10500,
      options: [
        { id: "egg", price: 900, label: { en: "Egg", fr: "Œuf", ar: "بيضة" } },
        { id: "bread", price: 1250, label: {
          en: "Freshly baked wholegrain bread with olives and rosemary",
          fr: "Pain complet tout juste sorti du four aux olives et au romarin",
          ar: "خبز كامل الحبوب طازج من الفرن مع الزيتون وإكليل الجبل",
        } },
        { id: "cheese", price: 2000, label: { en: "Cheese", fr: "Fromage", ar: "جبن" } },
      ],
    }],
  };
}
