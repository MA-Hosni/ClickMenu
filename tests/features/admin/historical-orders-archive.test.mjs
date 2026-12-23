import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import "../../support/register-types.mjs";

const requireTs = createRequire(import.meta.url);
const {
  createHistoricalOrdersArchiveController,
  isHistoricalArchiveFilterEmpty,
} = requireTs("../../../features/admin/historical-orders-archive.ts");

const row = (orderId = "00000000-0000-4000-8000-000000000001", overrides = {}) => ({
  orderId,
  createdAt: "1790000000000",
  status: "completed",
  customerName: "Guest",
  tableLabel: "Patio 1",
  totalMillimes: 4250,
  revision: 1790000000100,
  customerNotes: null,
  items: [{ productName: "Toast", quantity: 1, lineTotalMillimes: 4250, options: [] }],
  ...overrides,
});

const page = (orders, nextCursor = null) => ({
  orders,
  pagination: { limit: 25, nextCursor },
});

const response = (body, status = 200) => new Response(JSON.stringify(body), { status });

describe("past order archive", () => {
  it("requests cancellation reasons on both archive pages", async () => {
    const headers = [];
    const controller = createHistoricalOrdersArchiveController(async (_, options) => {
      headers.push(options.headers);
      return response(headers.length === 1 ? page([row()], "more") : page([]));
    });
    await controller.start();
    await controller.loadMore();
    assert.equal(headers.length, 2);
    assert.ok(headers.every(h => h["X-ClickMenu-Cancel-Reason"] === "1"));
  });

  it("knows when the archive has no filter", () => {
    assert.equal(isHistoricalArchiveFilterEmpty({ query: "", fromDate: "", toDate: "" }), true);
    assert.equal(isHistoricalArchiveFilterEmpty({ query: "  ", fromDate: "", toDate: "" }), true);
    assert.equal(isHistoricalArchiveFilterEmpty({ query: "", fromDate: "2026-09-01", toDate: "" }), false);
  });

  it("sends the search term and the date range to the list endpoint", async () => {
    const requests = [];
    const controller = createHistoricalOrdersArchiveController(async (url) => {
      requests.push(String(url));
      return response(page([row()]));
    });
    await controller.start();
    await controller.setFilter({ query: "patio", fromDate: "2026-09-01", toDate: "2026-09-30" });

    assert.match(requests[0], /\/api\/admin\/dine-in\/orders\?limit=25$/u);
    const filtered = new URL(requests[1], "https://clickmenu.example");
    assert.equal(filtered.searchParams.get("q"), "patio");
    assert.equal(filtered.searchParams.get("from"), "2026-09-01");
    assert.equal(filtered.searchParams.get("to"), "2026-09-30");
    assert.equal(controller.getSnapshot().orders.length, 1);
    assert.equal(controller.getSnapshot().query, "patio");
  });

  it("replaces the list and the cursor when the filter changes", async () => {
    let requestCount = 0;
    const controller = createHistoricalOrdersArchiveController(async () => {
      requestCount += 1;
      return requestCount === 1
        ? response(page([row()], "cursor-a"))
        : response(page([row("00000000-0000-4000-8000-000000000002")]));
    });
    await controller.start();
    assert.equal(controller.getSnapshot().nextCursor, "cursor-a");
    await controller.setFilter({ query: "guest", fromDate: "", toDate: "" });
    assert.equal(controller.getSnapshot().orders.length, 1);
    assert.equal(controller.getSnapshot().orders[0].orderId, "00000000-0000-4000-8000-000000000002");
    assert.equal(controller.getSnapshot().nextCursor, null);
  });

  it("appends a further page and keeps the filter", async () => {
    const requests = [];
    let requestCount = 0;
    const controller = createHistoricalOrdersArchiveController(async (url) => {
      requests.push(String(url));
      requestCount += 1;
      if (requestCount === 1) return response(page([row()], "cursor-next"));
      if (requestCount === 2) return response(page([row("00000000-0000-4000-8000-000000000002")], "cursor-next-2"));
      return response(page([row("00000000-0000-4000-8000-000000000003")]));
    });
    await controller.start();
    await controller.setFilter({ query: "patio", fromDate: "", toDate: "" });
    await controller.loadMore();
    assert.equal(controller.getSnapshot().orders.length, 2);
    const last = new URL(requests.at(-1), "https://clickmenu.example");
    assert.equal(last.searchParams.get("cursor"), "cursor-next-2");
    assert.equal(last.searchParams.get("q"), "patio");
  });

  const filter = query => ({ query, fromDate: "", toDate: "" });

  for (const status of [200, 503]) {
    it("keeps the active page locked when superseded pagination settles with " + status, async () => {
      const requests = [];
      const pages = [];
      const controller = createHistoricalOrdersArchiveController(async url => {
        const params = new URL(url, "https://clickmenu.example").searchParams;
        requests.push([params.get("q"), params.get("cursor")]);
        if (!params.has("cursor")) return response(page([row()], "same"));
        const next = Promise.withResolvers();
        pages.push(next);
        return next.promise;
      });
      await controller.start();
      const first = controller.loadMore();
      await controller.setFilter(filter("garden"));
      const middle = controller.loadMore();
      await controller.setFilter(filter("patio"));
      const active = controller.loadMore();
      await controller.loadMore();
      assert.deepEqual(requests, [
        [null, null], [null, "same"], ["garden", null], ["garden", "same"],
        ["patio", null], ["patio", "same"],
      ]);
      pages[1].resolve(response(page([row("00000000-0000-4000-8000-000000000003")]), status));
      await middle;
      pages[0].resolve(response(page([], "obsolete"), status));
      await first;
      const state = controller.getSnapshot();
      assert.equal(state.loadingMore, true);
      assert.equal(state.loadMoreError, false);
      assert.equal(state.nextCursor, "same");
      assert.deepEqual(state.orders, [row()]);
      await controller.loadMore();
      assert.equal(requests.length, 6);
      const extra = row("00000000-0000-4000-8000-000000000002");
      pages[2].resolve(response(page([row(), extra], "next")));
      await active;
      assert.deepEqual(controller.getSnapshot().orders, [row(), extra]);
      assert.equal(controller.getSnapshot().nextCursor, "next");
      assert.equal(controller.getSnapshot().loadingMore, false);
    });
  }

  it("paginates a new search even if the obsolete page never settles", async () => {
    const requests = [];
    const controller = createHistoricalOrdersArchiveController(async url => {
      requests.push(url);
      if (url.includes("cursor=old")) return new Promise(() => {});
      if (url.includes("cursor=current")) return response(page([row()]));
      return response(page([], url.includes("q=new") ? "current" : "old"));
    });
    await controller.start();
    void controller.loadMore();
    await controller.setFilter(filter("new"));
    const state = controller.getSnapshot();
    assert.equal(state.loading, false);
    assert.equal(state.nextCursor, "current");
    assert.equal(state.loadingMore, false);
    await controller.loadMore();
    assert.equal(requests.length, 4);
    assert.match(requests[3], /q=new&cursor=current$/u);
    assert.deepEqual(controller.getSnapshot().orders, [row()]);
  });

  it("clears pagination failure feedback as soon as a new search starts", async () => {
    const next = Promise.withResolvers();
    const controller = createHistoricalOrdersArchiveController(async url => {
      if (url.includes("q=new")) return next.promise;
      return url.includes("cursor=") ? response({}, 503) : response(page([row()], "old"));
    });
    await controller.start();
    await controller.loadMore();
    assert.equal(controller.getSnapshot().loadMoreError, true);
    const pending = controller.setFilter(filter("new"));
    assert.equal(controller.getSnapshot().loadMoreError, false);
    assert.equal(controller.getSnapshot().nextCursor, null);
    next.resolve(response(page([], "current")));
    await pending;
    assert.equal(controller.getSnapshot().nextCursor, "current");
  });

  it("ignores delayed pagination after a new search", async () => {
    const old = Promise.withResolvers();
    const controller = createHistoricalOrdersArchiveController(async url => {
      if (url.includes("cursor=")) return old.promise;
      return url.includes("q=new") ? response(page([])) : response(page([row()], "old"));
    });
    await controller.start();
    const pending = controller.loadMore();
    await controller.setFilter({ query: "new", fromDate: "", toDate: "" });
    old.resolve(response(page([row()], "stale")));
    await pending;
    assert.deepEqual(controller.getSnapshot().orders, []);
    assert.equal(controller.getSnapshot().nextCursor, null);
  });

  for (const status of [401, 403, 503]) {
    it("handles archive pagination HTTP " + status, async () => {
      const controller = createHistoricalOrdersArchiveController(async url => url.includes("cursor=")
        ? response({}, status) : response(page([row()], "next")));
      await controller.start();
      await controller.loadMore();
      const state = controller.getSnapshot();
      assert.deepEqual(state.orders, status === 503 ? [row()] : []);
      assert.equal(state.nextCursor, status === 503 ? "next" : null);
      assert.equal(state.loadMoreError, status === 503);
      assert.equal(state.error, status !== 503);
    });
  }

  it("keeps an empty result and reports the error state", async () => {
    const empty = createHistoricalOrdersArchiveController(async () => response(page([])));
    await empty.start();
    assert.deepEqual(empty.getSnapshot().orders, []);
    assert.equal(empty.getSnapshot().error, false);

    const failed = createHistoricalOrdersArchiveController(async () => new Response("no", { status: 503 }));
    await failed.start();
    assert.equal(failed.getSnapshot().error, true);
  });
});
