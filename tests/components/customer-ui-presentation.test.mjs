import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

function source(path) {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

const dialog = source("../../components/ui/dialog.tsx");
const modal = source("../../components/customer/shared/Modal.tsx");
const restaurantPage = source("../../components/customer/restaurant/RestaurantPage.tsx");
const checkout = source("../../components/customer/ordering/DineInCheckout.tsx");
const dishPhoto = source("../../components/customer/shared/DishPhoto.tsx");
const itemDetails = source("../../components/customer/menu/MenuItemDetails.tsx");
const sheet = source("../../components/ui/sheet.tsx");
const itemCard = source("../../components/customer/menu/MenuItemCard.tsx");
const menuSection = source("../../components/customer/menu/MenuSection.tsx");
const menuEditor = source("../../components/admin/menu/MenuItemEditor.tsx");

describe("customer UI presentation", () => {
  it("allows the product dialog to use its intended 520px width", () => {
    assert.match(modal, /w-\[min\(520px,calc\(100%-28px\)\)\]/u);
    assert.doesNotMatch(dialog, /sm:max-w-sm/u);
  });

  it("shows the reconciled dine-in subtotal in the floating order bar", () => {
    assert.match(restaurantPage, /reconcileDineInCart\(storefront\.cart, storefront\.catalog\.items\)/u);
    assert.match(restaurantPage, /formatTndPrice\(orderTotals\.subtotalMillimes, storefront\.language\)/u);
  });

  it("shows each cart line image and an accessible remove icon", () => {
    assert.match(checkout, /src=\{line\.item\?\.image \?\? null\}/u);
    assert.match(checkout, /aria-label=\{t\.dineRemove \+ " · " \+ description\}\s+onClick=\{\(\) => onQuantityChange\(line\.key, 0\)\}\s*>\s*<X/u);
  });

  it("keeps missing-photo placeholders centered in customer and admin image frames", () => {
    assert.match(dishPhoto, /photo-fallback bg-card/u);
    assert.match(dishPhoto, /className,\s*"flex flex-col items-center justify-center text-center"/u);
    assert.match(itemDetails, /alt=\{pickText\(item\.name, language\)\}\s+eager\s+className="w-full h-\[clamp\(7rem,26dvh,15rem\)\] object-cover/u);
  });

  it("passes caller-localized close labels through dialog and sheet primitives", () => {
    assert.match(dialog, /closeLabel = "Close"/u);
    assert.match(dialog, /aria-label=\{closeLabel\}/u);
    assert.match(sheet, /closeLabel = "Close"/u);
    assert.match(sheet, /aria-label=\{closeLabel\}/u);
    assert.match(modal, /closeLabel=\{closeLabel\}/u);
    assert.match(itemDetails, /closeLabel=\{t\.close\}/u);
    assert.match(checkout, /closeLabel=\{t\.close\}/u);
    assert.match(source("../../components/admin/tables/TablesPage.tsx"), /closeLabel=\{t\.close\}/u);
    assert.match(source("../../components/admin/orders/DineInOrderDetailDrawer.tsx"), /closeLabel=\{t\.close\}/u);
  });

  it("uses dietary flags for customer indicators and checkbox controls", () => {
    assert.match(itemCard, /item\.dietaryFlags\.map\(\(flag\)/u);
    assert.match(itemCard, /aria-label=\{t\.dietaryInformation\}/u);
    assert.match(menuSection, /!vegetarian \|\| hasPlantBasedFlag\(item\)/u);
    assert.doesNotMatch(itemCard, /item\.tags\.includes\("(?:vegetarian|vegan)"\)/u);
    assert.match(menuEditor, /checked=\{item\.dietaryFlags\.includes\(flag\)\}/u);
    assert.match(menuEditor, /dietaryFlags: toggleDietaryFlag/u);
  });
});
