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

describe("customer UI presentation", () => {
  it("allows the product dialog to use its intended 520px width", () => {
    assert.match(modal, /w-\[min\(520px,calc\(100%-28px\)\)\]/u);
    assert.doesNotMatch(dialog, /sm:max-w-sm/u);
  });

  it("shows the reconciled dine-in subtotal in the floating order bar", () => {
    assert.match(restaurantPage, /reconcileDineInCart\(storefront\.cart, storefront\.catalog\.items\)/u);
    assert.match(restaurantPage, /formatPrice\(orderTotals\.subtotalMillimes, storefront\.language\)\} TND/u);
  });

  it("shows each cart line image and an accessible remove icon", () => {
    assert.match(checkout, /src=\{line\.item\?\.image \?\? null\}/u);
    assert.match(checkout, /aria-label=\{t\.dineRemove\} onClick=\{\(\) => onQuantityChange\(line\.key, 0\)\}><X/u);
  });

  it("keeps missing-photo placeholders centered in customer and admin image frames", () => {
    assert.match(dishPhoto, /photo-fallback bg-card/u);
    assert.match(dishPhoto, /className,\s*"flex flex-col items-center justify-center text-center"/u);
    assert.match(itemDetails, /alt=\{pickText\(item\.name, language\)\}\s+className="h-full w-full"/u);
  });
});
