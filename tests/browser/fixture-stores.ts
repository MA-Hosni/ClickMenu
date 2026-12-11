import { createHash } from "node:crypto";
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
  return catalog;
}
