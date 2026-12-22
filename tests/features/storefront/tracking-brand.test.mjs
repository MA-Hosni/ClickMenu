import assert from "node:assert/strict";
import test from "node:test";
import { trackingBrand } from "../../../features/storefront/tracking-brand.ts";

test("branding requests only the public name and sends no tracking context", async t => {
  const { signal } = new AbortController();
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "/api/catalog/name");
    assert.deepEqual(options, { credentials: "omit", referrerPolicy: "no-referrer", signal });
    return Response.json({ name: "  مطعم الزيتونة " });
  });
  assert.equal(await trackingBrand(signal), "مطعم الزيتونة");
});

test("unavailable and malformed branding retain ClickMenu", async t => {
  const responses = [new Response(null, { status: 503 }), Response.json({ name: "  " }),
    Response.json({ name: 42 }), new Response("invalid")];
  t.mock.method(globalThis, "fetch", async () => responses.shift());
  while (responses.length) assert.equal(await trackingBrand(new AbortController().signal), "ClickMenu");
});

test("an aborted branding request safely falls back", async t => {
  t.mock.method(globalThis, "fetch", (_, { signal }) => new Promise((_, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  }));
  const controller = new AbortController();
  const result = trackingBrand(controller.signal);
  controller.abort();
  assert.equal(await result, "ClickMenu");
});
