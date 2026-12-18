import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import "../../support/register-types.mjs";

const requireTs = createRequire(import.meta.url);
const { POST } = requireTs("../../../app/api/orders/route.ts");

async function submitLegacyOrder(orderType) {
  return POST(new Request("http://localhost/api/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      id: "a".repeat(32),
      shop: "the-hood",
      details: { name: "Test customer", type: orderType },
      cart: [{ itemId: "burger", quantity: 1 }],
    }),
  }));
}

describe("retired legacy order endpoint", () => {
  it("rejects delivery submissions without creating an order", async () => {
    const response = await submitLegacyOrder("delivery");
    assert.equal(response.status, 410);
    assert.match((await response.json()).error, /no longer supported/i);
  });

  it("rejects takeaway submissions without creating an order", async () => {
    const response = await submitLegacyOrder("takeaway");
    assert.equal(response.status, 410);
    assert.match((await response.json()).error, /no longer supported/i);
  });

  it("does not trigger WhatsApp even when the request includes a WhatsApp URL", async () => {
    const response = await POST(new Request("http://localhost/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: "b".repeat(32),
        whatsapp: "https://wa.me/21612345678",
        details: { type: "dine-in", table: "1" },
      }),
    }));
    assert.equal(response.status, 410);
    assert.equal(response.headers.get("Location"), null);
  });
});
