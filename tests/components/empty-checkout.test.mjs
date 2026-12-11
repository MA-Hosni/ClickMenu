import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import "tsx/cjs";

const require = createRequire(import.meta.url);
const { copy } = require("../../features/storefront/i18n/copy.ts");

it("keeps browsing and prior order links available with the right empty-cart copy", (t) => {
  // Render the checkout content inline because the drawer portal has no server markup.
  const modalPath = require.resolve("../../components/customer/shared/Modal.tsx");
  require(modalPath);
  const original = require.cache[modalPath].exports;
  require.cache[modalPath].exports = ({ children }) => children;
  t.after(() => { require.cache[modalPath].exports = original; });
  const Checkout = require("../../components/customer/ordering/DineInCheckout.tsx").default;
  const orderId = "00000000-0000-4000-8000-000000000001";
  const token = "a".repeat(43);
  globalThis.window = { localStorage: { getItem: () => JSON.stringify({ orderId, token }) } };
  t.after(() => { delete globalThis.window; });
  for (const language of ["en", "fr", "ar"]) {
    const strings = copy[language];
    for (const [intakeEnabled, submitState, available] of [
      [true, { kind: "idle" }, true],
      [false, { kind: "idle" }, false],
      [true, { kind: "error", reason: "intake-disabled" }, false],
    ]) {
      const html = renderToStaticMarkup(createElement(Checkout, {
        open: true, language, intakeEnabled, catalog: { items: [] }, cart: [],
        checkout: { orderHistory: [{ orderId }], submitState },
      }));
      assert.ok(html.includes(available ? strings.empty : strings.cartEmpty));
      assert.equal(html.includes(strings.emptyText), available);
      assert.equal(html.includes(strings.orderingUnavailable), !available);
      assert.ok(html.includes(strings.continue));
      assert.ok(html.includes(`href="/track/${orderId}#${token}"`));
    }
  }
});
