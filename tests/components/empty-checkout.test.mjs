import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import "tsx/cjs";

const require = createRequire(import.meta.url);
const { copy } = require("../../features/storefront/i18n/copy.ts");

function inlineCheckout(t) {
  // Render the checkout content inline because the drawer portal has no server markup.
  const modalPath = require.resolve("../../components/customer/shared/Modal.tsx");
  require(modalPath);
  const original = require.cache[modalPath].exports;
  require.cache[modalPath].exports = ({ children }) => children;
  t.after(() => { require.cache[modalPath].exports = original; });
  return require("../../components/customer/ordering/DineInCheckout.tsx").default;
}

it("never formats invalid option prices or shows an invented checkout total", (t) => {
  const Checkout = inlineCheckout(t);
  const label = { en: "Toast", fr: "Tartine", ar: "خبز" };
  const html = renderToStaticMarkup(createElement(Checkout, {
    open: true, language: "en",
    catalog: { items: [{ id: "toast", name: label, price: 1500, available: true,
      options: [{ id: "extra", label, price: Number.NaN }] }] },
    cart: [{ key: "toast:extra", itemId: "toast", quantity: 1, optionIds: ["extra"] }],
    checkout: { ready: true, orderHistory: [], submitState: { kind: "idle" } },
  }));
  assert.ok(html.includes(copy.en.dinePriceInvalid));
  assert.doesNotMatch(html, /TND|data-cart-total/u);
});

it("keeps browsing available with the right empty-cart copy", (t) => {
  const Checkout = inlineCheckout(t);
  for (const language of ["en", "fr", "ar"]) {
    const strings = copy[language];
    for (const [orderingEnabled, submitState, available] of [
      [true, { kind: "idle" }, true],
      [false, { kind: "idle" }, false],
      [false, { kind: "error", reason: "intake-disabled" }, false],
    ]) {
      const html = renderToStaticMarkup(createElement(Checkout, {
        open: true, language, catalog: { items: [] }, cart: [],
        checkout: { orderingEnabled, ownership: "owner", submitState },
      }));
      assert.ok(html.includes(available ? strings.empty : strings.cartEmpty));
      assert.equal(html.includes(strings.emptyText), available);
      assert.equal(html.includes(strings.orderingUnavailable), !available);
      assert.ok(html.includes(strings.continue));
    }
  }
});
