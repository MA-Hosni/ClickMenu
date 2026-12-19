import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import "../../support/register-types.mjs";

const { watchTracking } = createRequire(import.meta.url)("../../../features/storefront/watch-tracking.ts");

function fixture(t, status) {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 100000 });
  t.mock.method(Math, "random", () => 0);
  const window = Object.assign(new EventTarget(), { setTimeout, clearTimeout });
  const document = Object.assign(new EventTarget(), { hidden: false });
  let reads = 0, result = 200, view;
  const environment = { window, document, navigator: { onLine: true }, fetch: async () => {
    reads++;
    return result === 200
      ? Response.json({ status, updatedAt: 123, orderReference: "ABCDEF12" })
      : new Response(null, { status: result, headers: result === 429 ? { "Retry-After": "30" } : {} });
  }};
  let watcher;
  t.after(() => watcher.stop());
  for (const [key, value] of Object.entries(environment)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous);
      else delete globalThis[key];
    });
  }
  watcher = watchTracking("order", "capability", next => { view = next; });
  return {
    ...watcher,
    get reads() { return reads; },
    get view() { return view; },
    respond(code) { result = code; },
    event(type) {
      if (type === "hide" || type === "show") {
        document.hidden = type === "hide";
        document.dispatchEvent(new Event("visibilitychange"));
      } else {
        if (type === "offline" || type === "online") environment.navigator.onLine = type === "online";
        window.dispatchEvent(new Event(type));
      }
    },
    async advance(ms = 0) {
      t.mock.timers.tick(ms);
      await new Promise(resolve => setImmediate(resolve));
    },
  };
}

for (const status of ["completed", "rejected", "cancelled"]) {
  test(status + " keeps the original observation through a failed explicit check and one failed retry", async t => {
    const f = fixture(t, status);
    await f.advance();
    const original = f.view.lastSync;
    f.respond(503);
    f.refresh();
    await f.advance();
    assert.equal(f.view.warning, "temporary");
    await f.advance(5000);
    assert.equal(f.view.lastSync, original);
    assert.equal(f.view.status.status, status);
    assert.equal(f.view.warning, "manual");
    assert.equal(f.reads, 3);
    f.event("hide");
    f.event("show");
    await f.advance(600000);
    assert.equal(f.reads, 3);
    assert.equal(f.view.warning, "manual");
    f.respond(200);
    f.refresh();
    await f.advance();
    assert.ok(f.view.lastSync > original);
    assert.equal(f.view.warning, undefined);
    await f.advance(600000);
    assert.equal(f.reads, 4);
  });
}

test("terminal cooldown survives refresh, visibility and offline transitions", async t => {
  const f = fixture(t, "completed");
  await f.advance();
  f.respond(429);
  f.refresh();
  await f.advance();
  assert.equal(f.view.warning, "waiting");
  f.refresh();
  f.event("hide");
  await f.advance(25000);
  f.event("show");
  f.event("offline");
  await f.advance(4999);
  f.event("online");
  f.refresh();
  assert.equal(f.reads, 2);
  f.respond(200);
  await f.advance(1);
  assert.equal(f.reads, 3);
  assert.equal(f.view.warning, undefined);
  await f.advance(600000);
  assert.equal(f.reads, 3);
});

test("terminal recovery respects a second cooldown without another automatic read", async t => {
  const f = fixture(t, "cancelled");
  await f.advance();
  f.respond(429);
  f.refresh();
  await f.advance();
  await f.advance(30000);
  f.refresh();
  await f.advance(29999);
  assert.equal(f.view.warning, "manualWaiting");
  await f.advance(1);
  assert.equal(f.view.warning, "manual");
  assert.equal(f.reads, 3);
  f.respond(404);
  f.refresh();
  await f.advance();
  assert.deepEqual(f.view, { unavailable: true });
});

test("retiring an identity aborts queued terminal recovery", async t => {
  const f = fixture(t, "rejected");
  await f.advance();
  f.respond(503);
  f.refresh();
  await f.advance();
  f.stop();
  f.event("focus");
  await f.advance(60000);
  assert.equal(f.reads, 2);
});

test("foreground events cannot shorten nonterminal temporary failure backoff", async t => {
  const f = fixture(t, "pending");
  f.respond(503);
  await f.advance();
  await f.advance(3000);
  f.event("focus");
  f.event("hide");
  f.event("show");
  await f.advance(1999);
  assert.equal(f.reads, 1);
  f.respond(200);
  await f.advance(1);
  assert.equal(f.reads, 2);
  assert.equal(f.view.status.status, "pending");
  await f.advance(15000);
  assert.equal(f.reads, 3);
});
