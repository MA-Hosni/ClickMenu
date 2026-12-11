import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { it } from "node:test";
import "../../support/register-types.mjs";
import { createTestCatalog } from "../../support/catalog-fixture.mjs";

const requireTs = createRequire(import.meta.url);
const { parsePriceDraft, firstInvalidPrice, priceDraftKey } = requireTs("../../../features/admin/price-draft.ts");

it("distinguishes blank, excessive precision and invalid prices from exact millimes", () => {
  for (const text of ["", " "]) assert.equal(parsePriceDraft(text).error, "priceRequired");
  assert.equal(parsePriceDraft("1.0000").error, "pricePrecision");
  for (const text of [".", "1,2", "-1", "1e3", "1000.001"]) {
    assert.equal(parsePriceDraft(text).error, "priceInvalid");
  }
  for (const [text, price] of [["0", 0], ["0.001", 1], ["12.", 12000], ["12.345", 12345], ["1000", 1000000]]) {
    assert.deepEqual(parsePriceDraft(text), { price });
  }
});

it("checks only live dish and option IDs across the whole catalog, regardless of order", () => {
  const catalog = createTestCatalog();
  const [dish, other] = catalog.items;
  const option = dish.options[1];
  other.options.push({ ...option });
  const key = priceDraftKey(dish.id, option.id);
  const drafts = new Map([[key, "3.4567"]]);
  dish.options.reverse();
  catalog.items.reverse();
  assert.equal(firstInvalidPrice(catalog, drafts).item.id, dish.id);
  dish.options.pop();
  assert.equal(firstInvalidPrice(catalog, drafts).key, key);
  dish.options.pop();
  assert.equal(firstInvalidPrice(catalog, drafts), undefined);
  drafts.set(dish.id, "");
  assert.equal(firstInvalidPrice(catalog, drafts).error, "priceRequired");
  drafts.set(dish.id, "0");
  assert.equal(firstInvalidPrice(catalog, drafts), undefined);
});
