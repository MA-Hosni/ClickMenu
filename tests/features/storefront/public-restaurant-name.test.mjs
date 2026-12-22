import test from "node:test";
import assert from "node:assert/strict";
import { createEmptyCatalog, publicRestaurantName } from "../../../features/catalog/menu-data.ts";

test("empty, seed and whitespace-only branding use the same public fallback", () => {
  assert.equal(createEmptyCatalog().settings.name, "ClickMenu");
  assert.equal(publicRestaurantName(0, "Old sample"), "ClickMenu");
  assert.equal(publicRestaurantName(2, null), "ClickMenu");
  assert.equal(publicRestaurantName(2, "   "), "ClickMenu");
});

test("published restaurant names retain the owner's spelling", () => {
  assert.equal(publicRestaurantName(1, "  Café الزيتونة  "), "Café الزيتونة");
});
