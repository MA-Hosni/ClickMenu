import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

function source(path) {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

const home = source("../../app/page.tsx");
const menuRoute = source("../../app/menu/page.tsx");
const tableRoute = source("../../app/t/[token]/page.tsx");
const restaurantPage = source("../../components/customer/restaurant/RestaurantPage.tsx");
const menuSection = source("../../components/customer/menu/MenuSection.tsx");
const itemCard = source("../../components/customer/menu/MenuItemCard.tsx");
const itemDetails = source("../../components/customer/menu/MenuItemDetails.tsx");

describe("public read-only menu", () => {
  it("uses the shared public catalog for home and menu routes, with table context only on validated QR routes", () => {
    assert.match(home, /readPublicCatalog\(\)/u);
    assert.match(menuRoute, /readCatalogForRequest/u);
    assert.match(tableRoute, /loadPublicTableMenu\(token/u);
    assert.match(tableRoute, /if \(!data\)/u);
    assert.match(tableRoute, /dineInTableToken=\{token\}/u);
    assert.match(restaurantPage, /const dineInMode = Boolean\(dineInTableToken\)/u);
    assert.match(restaurantPage, /orderingEnabled=\{orderingAvailable\}/u);
    assert.match(restaurantPage, /dineInMode && <DineInCheckout/u);
  });

  it("renders localized option names and prices read-only when ordering is unavailable", () => {
    assert.match(menuSection, /orderingEnabled=\{orderingEnabled\}/u);
    assert.match(itemDetails, /\{item\.options\.length > 0 && \(/u);
    assert.match(itemDetails, /const OptionRow = orderingEnabled \? "label" : "div"/u);
    assert.match(itemDetails, /item\.options\.map\(\(option\) => \(\s*<OptionRow/u);
    assert.match(itemDetails, /orderingEnabled && \(\s*<input\s+type="checkbox"/u);
    assert.match(itemDetails, /pickText\(option\.label, language\)/u);
    assert.match(itemDetails, /formatTndPrice\(option\.price, language\)/u);
    assert.match(itemDetails, /option\.price === 0 \? \(\s*t\.included/u);
  });

  it("keeps public dish details inspectable and exposes availability without cart controls", () => {
    assert.match(menuSection, /canInspectUnavailable=\{!dineInMode\}/u);
    assert.match(itemCard, /disabled=\{!item\.available && !canInspectUnavailable\}/u);
    assert.match(itemCard, /\{!orderingEnabled && !item\.available/u);
    assert.match(itemCard, /\{t\.sold\}/u);
    assert.match(itemDetails, /!item\.available && <p [^>]+>\{t\.sold\}/u);
    assert.match(itemDetails, /\{t\.sold\}/u);
  });

  it("does not expose active cart, quick-add, quantity, or checkout controls publicly", () => {
    assert.match(itemCard, /\{orderingEnabled && \(/u);
    assert.match(restaurantPage, /if \(!dineInMode \|\|/u);
    assert.match(restaurantPage, /dineInMode && \(storefront\.cart\.length/u);
    assert.match(restaurantPage, /dineInMode && <DineInCheckout/u);
    const actions = itemDetails.slice(itemDetails.lastIndexOf("{orderingEnabled && ("));
    assert.match(actions, /aria-label=\{t\.dineDecrease\}/u);
    assert.match(actions, /aria-label=\{t\.dineIncrease\}/u);
    assert.match(actions, /onClick=\{onAdd\}/u);
  });
});
