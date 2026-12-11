import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import "tsx/cjs";

const require = createRequire(import.meta.url);

test("catalog and review route exports enforce administrator access and mutation origin", async (t) => {
  let identity = null;
  const calls = [];
  const store = Object.fromEntries(
    ["readCatalog", "readCatalogReviewState", "saveCatalog", "reviewCatalogPrices"].map((name) => [
      name, async () => { calls.push(name); return { revision: 1 }; },
    ]),
  );
  for (const [id, exports] of [
    ["../../../app/auth.ts", { getCurrentUser: async () => identity }],
    ["../../../features/catalog/catalog-store.ts", store],
  ]) {
    const filename = require.resolve(id);
    const previous = require.cache[filename];
    require.cache[filename] = { id: filename, filename, loaded: true, exports };
    t.after(() => { if (previous) require.cache[filename] = previous; else delete require.cache[filename]; });
  }
  const catalog = require("../../../app/api/admin/catalog/route.ts");
  const review = require("../../../app/api/admin/catalog/review/route.ts");
  for (const get of [catalog.GET, review.GET]) assert.equal((await get()).status, 401);
  for (const [method, handler] of [["PUT", catalog.PUT], ["POST", review.POST]]) {
    const request = (origin) => new Request("https://menu.example/api/admin/catalog", {
      method, headers: { origin }, body: "invalid body",
    });
    identity = null;
    assert.equal((await handler(request("https://menu.example"))).status, 401);
    identity = { name: "Administrator" };
    assert.equal((await handler(request("https://other.example"))).status, 403);
  }
  assert.deepEqual(calls, []);
  for (const get of [catalog.GET, review.GET]) assert.equal((await get()).status, 200);
  assert.deepEqual(calls, ["readCatalog", "readCatalogReviewState"]);
});
