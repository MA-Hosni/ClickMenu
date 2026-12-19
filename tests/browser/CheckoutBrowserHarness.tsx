"use client";

import { useState } from "react";
import DineInCheckout from "../../components/customer/ordering/DineInCheckout";
import { getDineInStorage, readCartSnapshot, saveDineInCart, withDineInTableLock } from "../../features/storefront/dine-in-order";
import { addToCart, stepCartQuantity } from "../../lib/cart";
import type { CartItem, Language } from "../../lib/types";
import { useDineInCheckout } from "../../features/storefront/useDineInCheckout";
import { postBrowserTestSubmission } from "./checkout-test-transport";
import DishPhoto from "../../components/customer/shared/DishPhoto";

import { catalog as base } from "./fixture-catalog";

const catalog = { ...base, items: [...base.items, {
  ...base.items[0], id: "test-drink", name: { en: "Juice", fr: "Jus", ar: "عصير" },
}] };


// This test-only transport targets a path with no application handler. Playwright
// supplies the mock; outside the runner, it can only receive a 404, never an order.
const submitSyntheticOrder = (operation: Parameters<typeof postBrowserTestSubmission>[0]) =>
  postBrowserTestSubmission(operation);

export default function CheckoutBrowserHarness({ tableToken }: { tableToken: string }) {
  const language: Language = tableToken.startsWith("E") ? "fr" : tableToken.startsWith("F") ? "ar" : "en";
  const [cart, setCart] = useState<CartItem[]>([]);
  const [destination, navigate] = useState<"cart" | "orders" | "bill">("cart");
  const [open, setOpen] = useState(false);
  const checkout = useDineInCheckout({
    tableToken,
    menuItems: catalog.items,
    cart,
    setCart,
    storefrontReady: true,
    submitOperation: submitSyntheticOrder,
  });

  const editCart = async (change: (items: CartItem[]) => CartItem[]) => {
    await withDineInTableLock(tableToken, async () => {
      const storage = getDineInStorage();
      if (!storage) return;
      const { items } = await readCartSnapshot(storage, tableToken);
      const next = change(items);
      if (await saveDineInCart(storage, tableToken, next)) setCart(next);
    }).catch(() => { /* Leave the last saved selection intact on coordination failure. */ });
  };

  return (
    <main ref={node => { if (node) node.dataset.hydrated = "true"; }} dir={language === "ar" ? "rtl" : "ltr"}>
      <div data-testid="dish-photo-placeholder">
        <DishPhoto src={catalog.items[0].image} alt="Synthetic sandwich" />
      </div>
      <p data-testid="pending-state">{checkout.pendingStatus}</p>
      <button type="button" data-testid="add-test-item" onClick={() =>
        editCart(items => addToCart(items, catalog.items[0]))
      }>Add synthetic item</button>
      <button type="button" onClick={() =>
        editCart(items => catalog.items.reduce((draft, product) => addToCart(draft, product), items))
      }>Add two products</button>
      <button type="button" data-testid="open-checkout" onClick={() => setOpen(true)}>Open checkout</button>
      <DineInCheckout
        open={open}
        destination={destination}
        navigate={navigate}
        onClose={() => { setOpen(false); navigate("cart"); }}
        language={language}
        catalog={catalog}
        cart={cart}
        onQuantityChange={(key, step) => editCart(current => stepCartQuantity(current, key, step))}
        onRefreshCatalog={() => {}}
        checkout={checkout}
      />
    </main>
  );
}
