import { formatTndPrice } from "../../lib/money.ts";
import { discoveryCatalog } from "./discovery-catalog.ts";
import { verifyOwnerMenu } from "../e2e/owner-menu.mjs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { Buffer } from "node:buffer";
import { test as base, expect } from "@playwright/test";
import { registerAudit } from "./integrated-quality.mjs";
import { registerQuality } from "./quality-regressions.mjs";
import { registerAcceptance, publicAssets, ready } from "./acceptance.mjs";
import { capturePath } from "./audit-captures.mjs";
import { registerResilience } from "./resilience.mjs";

const baseURL = process.env.CLICKMENU_CHECKOUT_BROWSER_BASE_URL;
if (!/^http:\/\/127\.0\.0\.1:\d+$/u.test(baseURL ?? ""))
  throw new Error("Checkout browser tests require an isolated loopback base URL.");
const tokenA = "A".repeat(43);
const tokenB = "C".repeat(43);
const trackingToken = Buffer.alloc(32, 7).toString("base64url");
const firstOrderId = "00000000-0000-4000-8000-000000000001";
const secondOrderId = "00000000-0000-4000-8000-000000000002";
const item = { productId: "test-product", quantity: 1, optionIds: [] };

const test = base.extend({
  isolated: async ({ browser }, provide) => {
    const session = await createBrowserSession(browser);
    if (process.env.CLICKMENU_G3 || process.env.CLICKMENU_WORKFLOWS) await publicAssets(session.context);
    try { await provide(session); }
    finally { await session.context.close(); }
  },
});

async function workflowShot(page, name) {
  if (!process.env.CLICKMENU_WORKFLOWS) return;
  await ready(page);
  const path = capturePath(test.info().project.name + "-" + name);
  await page.screenshot({ path, animations: "disabled", quality: 85 });
}

async function createBrowserSession(browser) {
  const context = await browser.newContext({ baseURL, serviceWorkers: "block" });
  const requests = [];
  const blocked = [];
  const waiters = [];
  const receipts = new Map();
  let responder = null;
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== baseURL || url.pathname.startsWith("/api/")) {
      blocked.push(`${route.request().method()} ${url.origin}${url.pathname}`);
      await route.abort("blockedbyclient");
      return;
    }
    await route.continue();
  });
  await context.route(baseURL + "/api/catalog/name", route => route.fulfill({ json: { name: "ClickMenu" } }));
  await context.route(baseURL + "/api/club/wallet", route => {
    assert.ok(route.request().postDataJSON().account);
    return route.fulfill({ json: { awards: [], identity: { fullName: "Émilie علي", remaining: 3600000 } } });
  });
  await context.route(baseURL + "/api/club/session", route => {
    if (route.request().method() !== "GET") return route.fallback();
    return route.fulfill({ json: { member: null } });
  });
  await context.route(baseURL + "/api/dine-in/context", route => {
    if (route.request().method() !== "POST") return route.fallback();
    return route.fulfill({ json: { state: "available", orderingEnabled: true, claim: "a".repeat(64) } });
  });
  await context.route("**/browser-test/order-mock", async (route) => {
    if (route.request().method() !== "POST") {
      blocked.push(`unexpected method ${route.request().method()} for test order transport`);
      await route.abort("blockedbyclient");
      return;
    }
    const request = {
      key: route.request().headers()["idempotency-key"],
      body: route.request().postData() ?? "",
    };
    requests.push(request);
    waiters.shift()?.(request);
    let response;
    if (responder) response = await responder(request, requests.length - 1);
    else {
      let receipt = receipts.get(request.key);
      if (!receipt) {
        receipt = {
          orderId: requests.length === 1 ? firstOrderId : secondOrderId,
          trackingToken,
          status: "pending",
          createdAt: 1_800_000_000_000,
        };
        receipts.set(request.key, receipt);
      }
      response = { status: 201, body: receipt };
    }
    await route.fulfill({ status: response.status, contentType: "application/json", body: JSON.stringify(response.body) });
  });
  return {
    context,
    requests,
    blocked,
    setResponder(value) { responder = value; },
    nextRequest() { return new Promise((resolve) => waiters.push(resolve)); },
    assertIsolated() { assert.deepEqual(blocked, [], `blocked unexpected network requests: ${blocked.join(", ")}`); },
  };
}

for (const [prefix, place, unavailable, refresh] of [
  ["D", "Place dine-in order", "Ordering is temporarily unavailable", "Check ordering access"],
  ["E", "Envoyer la commande sur place", "La commande est temporairement indisponible", "Vérifier l’accès à la commande"],
  ["F", "إرسال طلب داخل المطعم", "الطلب غير متاح مؤقتًا", "تحقق من صلاحية الطلب"],
]) {
  test(`ordering switch preserves the cart and waits for a deliberate submission in ${prefix}`, async ({ isolated }) => {
    // The generated checkout project has no public directory. Serve the real
    // local fonts before navigation, as in the cross-engine workflows.
    await publicAssets(isolated.context);
    let orderingEnabled = false;
    const checking = Promise.withResolvers();
    const resume = Promise.withResolvers();
    await isolated.context.route("**/api/dine-in/context", async route => {
      const enabled = orderingEnabled;
      if (enabled) {
        checking.resolve();
        await resume.promise;
      }
      await route.fulfill({ json: { state: "available", claim: "a".repeat(64), orderingEnabled: enabled } });
    });
    const page = await newPage(isolated, prefix.repeat(43));
    await openCheckout(page, { addItem: true });
    const button = page.getByRole("button", { name: place });
    await expect(page.getByText(unavailable, { exact: false })).toBeVisible();
    await expect(button).toBeDisabled();
    orderingEnabled = true;
    try {
      await page.getByRole("button", { name: refresh }).click();
      await checking.promise;
      await expect(button).toBeDisabled();
      assert.equal(isolated.requests.length, 0);
    } finally {
      resume.resolve();
    }
    await expect(button).toBeEnabled();
    assert.equal(isolated.requests.length, 0);
    await button.click();
    await expect.poll(() => isolated.requests.length).toBe(1);
    assert.deepEqual(JSON.parse(isolated.requests[0].body).items, [item]);
    isolated.assertIsolated();
  });
}

test("competing phones keep the losing cart and cannot resubmit into an owned table", async ({ isolated, browser }) => {
  const second = await createBrowserSession(browser);
  const token = "D".repeat(43);
  let committed = false;
  try {
    for (const phone of [isolated, second]) {
      await phone.context.route("**/api/dine-in/context", route => route.fulfill({
        json: committed ? { state: phone === isolated ? "owner" : "other" }
          : { state: "available", orderingEnabled: true, claim: (phone === isolated ? "a" : "b").repeat(64) },
      }));
    }
    const [a, b] = await Promise.all([newPage(isolated, token), newPage(second, token)]);
    await Promise.all([openCheckout(a, { addItem: true }), openCheckout(b, { addItem: true })]);
    const place = b.getByRole("button", { name: "Place dine-in order" });
    await expect(place).toBeEnabled();
    await submitOrder(a);
    committed = true;
    assert.equal(JSON.parse(isolated.requests[0].body).claim, "a".repeat(64));
    second.setResponder(() => ({ status: 409, body: { code: "stale_revision" } }));
    await place.click();
    await expect(b.getByText(/Another device is managing/)).toBeVisible();
    await expect(b.getByRole("heading", { name: "Synthetic sandwich" })).toBeVisible();
    await expect(b.getByRole("button", { name: /Retry/ })).toBeDisabled();
    assert.equal(second.requests.length, 1);
    second.assertIsolated();
    isolated.assertIsolated();
  } finally { await second.context.close(); }
});

for (const variant of ["stalled", "failed", "saved"]) {
  test("tracking remains usable with " + variant + " branding", async ({ isolated }) => {
    const page = await isolated.context.newPage();
    const pending = Promise.withResolvers();
    const requested = Promise.withResolvers();
    const delivered = Promise.withResolvers();
    const failures = new Map();
    if (variant === "stalled") {
      await page.clock.install();
      page.on("requestfailed", request => {
        failures.set(request, request.failure()?.errorText);
      });
    }
    await page.route("**/api/catalog/name", async route => {
      requested.resolve(route.request());
      if (variant === "stalled") {
        await pending.promise;
        await route.fulfill({ json: { name: "Café Olive" } });
        delivered.resolve();
        return;
      }
      if (variant === "failed") return route.fulfill({ status: 503 });
      return route.fulfill({ json: { name: "Café Olive" } });
    });
    await page.route("**/api/dine-in/orders/*/tracking", route =>
      route.fulfill({ json: { orderReference: "00000000", status: "completed", updatedAt: 123 } }));
    try {
      await page.goto("/track/" + firstOrderId + "#" + trackingToken);
      const request = await requested.promise;
      await expect(page.getByText("Order complete", { exact: true })).toBeVisible();
      await expect(page.getByRole("button", { name: "Refresh status", exact: true })).toBeVisible();
      const name = variant === "saved" ? "Café Olive" : "ClickMenu";
      await expect(page.locator('header a[href="/"]')).toHaveText(name);
      await expect(page).toHaveTitle("Order tracking · " + name);
      if (variant === "stalled") {
        await page.clock.fastForward(3001);
        pending.resolve();
        await delivered.promise;
        await expect.poll(() => failures.get(request)).toMatch(/abort|cancel/i);
        await expect(page.locator('header a[href="/"]')).toHaveText("ClickMenu");
        await expect(page).toHaveTitle("Order tracking · ClickMenu");
        await expect(page.getByText("Order complete", { exact: true })).toBeVisible();
      }
    } finally {
      pending.resolve();
    }
    isolated.assertIsolated();
  });
}

test("terminal tracking requires an authoritative recovery after a failed check", { tag: "@workflow" }, async ({ isolated }) => {
  const page = await isolated.context.newPage();
  const now = new Date("2026-12-19T10:00:00Z");
  await page.clock.install({ time: now });
  let reads = 0;
  await page.route("**/api/dine-in/orders/*/tracking", route => {
    reads++;
    if (reads === 2 || reads === 3) return route.fulfill({ status: 503 });
    if (reads === 4) return route.fulfill({ status: 429, headers: { "Retry-After": "30" } });
    return route.fulfill({ json: { orderReference: "00000000", status: "completed", updatedAt: 123 } });
  });
  await page.goto("/track/" + firstOrderId + "#" + trackingToken);
  await expect(page.getByText("Order complete", { exact: true })).toBeVisible();
  await page.clock.pauseAt(new Date(now.getTime() + 60000));
  const refresh = page.getByRole("button", { name: "Refresh status", exact: true });
  const warning = page.locator("[data-tracking-warning]");
  await refresh.focus();
  await page.keyboard.press("Enter");
  await expect(warning).toContainText("temporarily unavailable");
  const observed = await warning.locator("bdi").innerText();
  await page.clock.fastForward(6000);
  await expect(warning).toContainText("Refresh to try again");
  await expect(warning.locator("bdi")).toHaveText(observed);
  await expect(page.getByText("Last known status")).toBeVisible();
  await refresh.focus();
  await page.keyboard.press("Space");
  await expect(warning).toContainText("automatically");
  await expect(refresh).toBeDisabled();
  await page.clock.fastForward(29999);
  assert.equal(reads, 4);
  await page.clock.fastForward(3001);
  await expect(warning).toHaveCount(0);
  await expect(page.getByText("Current status")).toBeVisible();
  await page.clock.fastForward(600000);
  assert.equal(reads, 5);
});

test("private tracking pauses, recovers and retires obsolete observations", { tag: "@workflow" }, async ({ isolated }) => {
  const page = await isolated.context.newPage();
  await page.clock.install();
  let reads = 0;
  const held = Promise.withResolvers();
  await page.route("**/api/dine-in/orders/*/tracking", async route => {
    const n = ++reads;
    if (n === 1) await held.promise;
    if (n === 2) return route.fulfill({ status: 429, headers: { "Retry-After": "60" } });
    if (n === 3) return route.fulfill({ status: 503 });
    if (n === 5) return route.fulfill({ json: { orderReference: "00000000", status: "pending", updatedAt: 1 } });
    if (n === 7) return route.fulfill({ status: 404 });
    return route.fulfill({ json: { orderReference: "00000000", status: n === 6 ? "completed" : n === 1 ? "pending" : "preparing", updatedAt: 100+n } });
  });
  const burst = () => page.evaluate(() => {
    window.dispatchEvent(new Event("focus"));
    window.dispatchEvent(new Event("online"));
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.goto("/track/" + firstOrderId + "#" + trackingToken);
  await expect.poll(() => reads).toBe(1);
  await burst();
  held.resolve();
  const step = page.locator('[aria-current="step"]');
  await expect(step).toHaveText("Received");
  await burst();
  assert.equal(reads, 1);
  const refresh = page.locator("section button").last();
  await refresh.click();
  await expect(page.getByText("Last known status")).toBeVisible();
  await expect(refresh).toBeDisabled();
  await page.clock.fastForward(59000);
  await burst();
  assert.equal(reads, 2);
  await page.clock.fastForward(5000);
  await expect.poll(() => reads).toBe(3);
  await expect(page.getByText(/temporarily unavailable/i)).toBeVisible();
  await expect(step).toHaveText("Received");
  await page.clock.fastForward(15000);
  await expect(step).toHaveText("Being prepared");
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { value: true, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.clock.fastForward(60000);
  assert.equal(reads, 4);
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.getByText("Last known status")).toBeVisible();
  await expect(step).toHaveText("Being prepared");
  await page.evaluate(() => window.dispatchEvent(new Event("offline")));
  await page.clock.fastForward(60000);
  assert.equal(reads, 5);
  await burst();
  await expect(step).toHaveText("Completed");
  await page.clock.fastForward(60000);
  await burst();
  assert.equal(reads, 6);
  await refresh.click();
  await expect(page.locator("section").getByRole("alert")).toBeVisible();
  await expect(page.locator("strong")).toHaveCount(0);
  await expect.poll(() => page.evaluate(id => localStorage.getItem("tabletap:order-tracking:v1:" + id), firstOrderId)).toBeNull();
  await page.clock.fastForward(60000);
  assert.equal(reads, 7);
  await page.evaluate(() => { location.hash = "C".repeat(43); });
  await expect(step).toHaveText("Being prepared");
  await page.getByRole("button", { name: /Forget this order/ }).click();
  await page.clock.fastForward(60000);
  assert.equal(reads, 8);
  await expect(page.locator("strong")).toHaveCount(0);
});

for (const scenario of ["same", "twice", "restore", "replacement", "logout", "claim", "guest"]) {
  test("M03 recovery after context loss " + scenario, async ({ isolated }) => {
    const page = await isolated.context.newPage();
    await page.clock.install();
    const original = {
      state: "available",
      orderingEnabled: true,
      claim: "a".repeat(64),
      ...(scenario !== "guest" && { account: "b".repeat(64) }),
    };
    let context = original;
    await page.route("**/api/dine-in/context", (route) =>
      route.fulfill(context ? { json: context } : { status: 503, json: {} }),
    );
    await page.goto("/browser-test/checkout/" + "D".repeat(43));
    await openCheckout(page, { addItem: true });
    const place = page.getByRole("button", { name: "Place dine-in order" });
    await expect(place).toBeEnabled();
    if (scenario !== "guest") {
      await expect(page.locator("[data-ordering-member]")).toContainText("Émilie علي");
      await expect(page.locator('input[autocomplete="name"]')).toHaveCount(0);
    }
    const refresh = async () => {
      const read = page.waitForResponse("**/api/dine-in/context");
      await page.clock.fastForward(65000);
      await (await read).finished();
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
    };
    if (scenario === "restore") {
      await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
    } else {
      context = null;
      await refresh();
      if (scenario === "twice") await refresh();
    }
    await expect(place).toBeDisabled();
    context = { ...original };
    if (scenario === "logout") delete context.account;
    if (scenario === "replacement") context.account = "c".repeat(64);
    if (scenario === "claim") context.claim = "d".repeat(64);
    await refresh();
    await expect(page.getByRole("heading", { name: "Synthetic sandwich" })).toBeVisible();
    if (["logout", "replacement", "claim"].includes(scenario)) {
      await expect(page.getByText(/Ordering access changed/)).toBeVisible();
      if (scenario === "logout") {
        const loggedOut = context;
        context = null;
        await refresh();
        context = loggedOut;
        await refresh();
        await expect(page.getByText(/Ordering access changed/)).toBeVisible({ timeout: 2000 });
      }
      await expect(place).toBeDisabled();
    } else {
      await expect(place).toBeEnabled({ timeout: 2000 });
    }
    if (process.env.CLICKMENU_M03 && ["same", "replacement"].includes(scenario))
      await page.screenshot({ path: capturePath("context-" + scenario) });
    assert.equal(isolated.requests.length, 0);
  });
}

test("M03 recovery requires review when association stops", async ({ isolated }) => {
  const token = "D".repeat(43);
  const context = {
    state: "available",
    claim: "a".repeat(64),
    account: "b".repeat(64),
    orderingEnabled: true,
  };
  await isolated.context.route("**/api/dine-in/context", (route) => route.fulfill({ json: context }));
  const page = await newPage(isolated, token);
  await openCheckout(page, { addItem: true });
  isolated.setResponder(() => {
    delete context.account;
    return { status: 409, body: { code: "stale_revision" } };
  });
  await page.getByRole("button", { name: "Place dine-in order" }).click();
  const abandon = page.getByRole("button", { name: /Abandon this attempt/ });
  await expect(abandon).toBeVisible();
  const pending = await readPrimary(page, token);
  assert.ok(JSON.parse(pending.payloadJson).account);
  assert.equal(JSON.parse(pending.payloadJson).customerName, undefined);
  await abandon.click();
  await expect(page.getByTestId("pending-state")).toHaveText("none");
  await expect(page.getByRole("heading", { name: "Synthetic sandwich" })).toBeVisible();
  assert.deepEqual(isolated.requests, [{ key: pending.idempotencyKey, body: pending.payloadJson }]);
});

for (const committed of [true, false]) {
  test("M03 recovery across legacy rejection committed=" + committed, async ({ isolated }) => {
    const token = "D".repeat(43);
    await isolated.context.route("**/api/dine-in/context", (route) =>
      route.fulfill({
        json: {
          state: "available",
          claim: "a".repeat(64),
          account: "b".repeat(64),
          orderingEnabled: true,
        },
      }),
    );
    const page = await newPage(isolated, token);
    await openCheckout(page, { addItem: true });
    isolated.setResponder((_, index) =>
      index === 0
        ? { status: 503, body: {} }
        : index === 1
          ? { status: 400, body: { code: "invalid_request" } }
          : committed
            ? {
                status: 200,
                body: { orderId: firstOrderId, trackingToken, status: "pending", createdAt: 1800000000000 },
              }
            : { status: 400, body: { code: "invalid_selection" } },
    );
    await page.getByRole("button", { name: "Place dine-in order" }).click();
    const retry = page.getByRole("button", { name: "Retry the same order" });
    await expect(retry).toBeEnabled();
    const frozen = await readPrimary(page, token);
    assert.ok(JSON.parse(frozen.payloadJson).account);
    await retry.click();
    await expect.poll(() => isolated.requests.length).toBe(2);
    await expect(retry).toBeEnabled({ timeout: 2000 });
    assert.deepEqual(await readPrimary(page, token), frozen);
    if (process.env.CLICKMENU_M03 && committed) await page.screenshot({ path: capturePath("legacy-retry") });
    await page.reload();
    await openCheckout(page);
    await retry.click();
    if (committed) await expect(page.getByRole("heading", { name: "Order received" })).toBeVisible();
    else {
      await expect(page.getByTestId("pending-state")).toHaveText("none");
      await expect(page.getByRole("heading", { name: "Synthetic sandwich" })).toBeVisible();
    }
    assert.deepEqual(
      isolated.requests,
      Array(3).fill({ key: frozen.idempotencyKey, body: frozen.payloadJson }),
    );
  });
}

test("shared Wi-Fi coalesces lifecycle bursts and honors Retry-After without rebinding the cart", async ({ isolated }) => {
  const page = await isolated.context.newPage();
  await page.clock.install();
  let reads = 0;
  const gate = Promise.withResolvers();
  await isolated.context.route("**/api/dine-in/context", async route => {
    reads++;
    if (reads === 1) await gate.promise;
    if (reads === 2) return route.fulfill({ status: 429, headers: { "Retry-After": "60" }, json: {} });
    return route.fulfill({ json: reads === 1 ? { state: "owner", orderingEnabled: true, claim: "a".repeat(64) }
      : { state: "unowned", orderingEnabled: true, claim: "b".repeat(64) } });
  });
  const burst = () => page.evaluate(() => {
    window.dispatchEvent(new Event("focus"));
    window.dispatchEvent(new Event("online"));
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.goto(`/browser-test/checkout/${"D".repeat(43)}`);
  await openCheckout(page, { addItem: true });
  await expect.poll(() => reads).toBe(1);
  await burst();
  gate.resolve();
  const place = page.getByRole("button", { name: "Place dine-in order" });
  await expect(place).toBeEnabled();
  await burst();
  assert.equal(reads, 1);
  await page.clock.fastForward(15000);
  await expect(page.getByText(/Orders and bill are temporarily unavailable/)).toBeVisible();
  await expect(place).toBeDisabled();
  await page.clock.fastForward(50000);
  await burst();
  await page.getByRole("button", { name: "Check ordering access" }).click();
  assert.equal(reads, 2);
  await page.clock.fastForward(15000);
  await burst();
  await expect(page.getByText(/Ordering access changed/)).toBeVisible();
  await expect(place).toBeDisabled();
  await expect(page.getByRole("heading", { name: "Synthetic sandwich" })).toBeVisible();
  assert.equal(reads, 3);
  assert.equal(isolated.requests.length, 0);
});

test("parallel tabs and reload retain the original claim for a lost response", async ({ isolated }) => {
  const token = "D".repeat(43);
  const claim = "e".repeat(64);
  await isolated.context.route("**/api/dine-in/context", route => route.fulfill({
    json: isolated.requests.length ? { state: "owner" } : { state: "available", orderingEnabled: true, claim },
  }));
  const [a, b] = await Promise.all([newPage(isolated, token), newPage(isolated, token)]);
  await openCheckout(a, { addItem: true });
  isolated.setResponder(() => ({ status: 500, body: {} }));
  await a.getByRole("button", { name: "Place dine-in order" }).click();
  await expect(b.getByTestId("pending-state")).toHaveText("retryable");
  await b.reload();
  await openCheckout(b);
  isolated.setResponder(null);
  await b.getByRole("button", { name: /Retry/ }).click();
  await expect(b.getByRole("heading", { name: "Order received", exact: true })).toBeVisible();
  assert.equal(JSON.parse(isolated.requests[0].body).claim, claim);
  assert.deepEqual(isolated.requests[1], isolated.requests[0]);
  isolated.assertIsolated();
});

test("owner continues shopping, retries round two and controls a bill shared with another phone", { tag: "@workflow" }, async ({ isolated, browser }) => {
  const viewer = await createBrowserSession(browser);
  const token = "D".repeat(43);
  let requested = false, cancelled = false;
  const actions = [];
  try {
    for (const phone of [isolated, viewer]) {
      await phone.context.route("**/api/dine-in/context", route => {
        const owner = phone === isolated;
        const count = new Set(isolated.requests.map(r => r.key)).size;
        const rounds = Array.from({ length: count }, (_, i) => ({
          number: i + 1, time: 1800000000000 + i, status: i === 0 && cancelled ? "cancelled" : "pending",
          items: [{ name: "Coffee", quantity: 1, total: 4000, unit: 4000, options: [] }], total: 4000,
          ...(owner && (!cancelled || i) ? { cancel: { ticket: firstOrderId, revision: "1" } } : {}),
        }));
        return route.fulfill({ json: {
          state: !count ? "available" : owner ? "owner" : "other",
          orderingEnabled: true,
          claim: owner ? (count ? "b" : "a").repeat(64) : undefined,
          session: count ? { page: 0, count, rounds, accepted: 0, pending: (count - Number(cancelled))*4000, requested } : null,
        } });
      });
    }
    await isolated.context.route("**/api/dine-in/session", route => {
      const { action } = route.request().postDataJSON();
      actions.push(action);
      if (action === "request") requested = true;
      else cancelled = true;
      return route.fulfill({ json: { revision: "2" } });
    });
    const a = await newPage(isolated, token);
    await openCheckout(a, { addItem: true });
    await submitOrder(a);
    await a.getByRole("button", { name: "Bill", exact: true }).click();
    await a.getByRole("button", { name: "Request bill" }).click();
    await expect(a.getByText("Bill requested")).toBeVisible();
    const b = await newPage(viewer, token);
    await openCheckout(b);
    await expect(b.getByRole("navigation", { name:"Orders and bill" })).toBeVisible();
    await expect(b.getByText(/Coffee × 1/)).toBeVisible();
    await expect(b.getByRole("button", { name: "Cancel this order" })).toHaveCount(0);
    await a.getByRole("button", { name: "Orders", exact:true }).click();
    await a.getByRole("button", { name: "Cancel this order" }).click();
    await a.getByRole("button", { name: "Yes, cancel order" }).click();
    await expect(a.getByText("This order was cancelled.")).toBeVisible();
    await a.getByRole("button", { name: "Receipt", exact:true }).click();
    await a.getByRole("button", { name: "Order something else" }).click();
    await openCheckout(a, { addItem: true });
    isolated.setResponder(() => ({ status: 500, body: {} }));
    await a.getByRole("button", { name: "Place dine-in order" }).click();
    await expect(a.getByRole("button", { name: /Retry/ })).toBeEnabled();
    await a.reload();
    await openCheckout(a);
    isolated.setResponder(null);
    await a.getByRole("button", { name: /Retry/ }).click();
    await a.getByRole("button", { name: "Orders", exact:true }).click();
    await expect(a.getByText(/Coffee × 1/)).toHaveCount(2);
  await workflowShot(a, "round");
    assert.deepEqual(isolated.requests[1], isolated.requests[2]);
    assert.notEqual(isolated.requests[0].key, isolated.requests[1].key);
    assert.equal(JSON.parse(isolated.requests[1].body).items.length, 1);
    assert.deepEqual(actions, ["request", "cancel"]);
    viewer.assertIsolated();
    isolated.assertIsolated();
  } finally { await viewer.context.close(); }
});

for (const [letter, label] of [["E", "Commandes et addition"], ["F", "الطلبات والحساب"]]) {
  test("shared bill in " + label, async ({ isolated }) => {
    await isolated.context.route("**/api/dine-in/context", route => route.fulfill({
      json: { state: "other", session: { accepted: 1000, pending: 0, requested: false, rounds: [], count: 0, page: 0 } },
    }));
    const page = await newPage(isolated, letter.repeat(43));
    await openCheckout(page);
    await expect(page.getByRole("navigation",{name:label})).toBeVisible();
    await expect(page.locator("main")).toHaveAttribute("dir", letter === "F" ? "rtl" : "ltr");
  });
}

test("offline round stays frozen until a deliberate online retry", async ({ isolated }) => {
  const token = "D".repeat(43);
  await isolated.context.route("**/api/dine-in/context", route => route.fulfill({
    json: { state: "owner", orderingEnabled: true, claim: "b".repeat(64) },
  }));
  const page = await newPage(isolated, token);
  await openCheckout(page, { addItem: true });
  await isolated.context.setOffline(true);
  await page.getByRole("button", { name: "Place dine-in order" }).click();
  await expect(page.getByText(/Offline\. Your saved order/)).toBeVisible();
  const frozen = await readPrimary(page, token);
  assert.equal(isolated.requests.length, 0);
  await isolated.context.setOffline(false);
  await page.getByRole("button", { name: /Retry/ }).click();
  await expect(page.getByRole("heading", { name: "Order received", exact: true })).toBeVisible();
  assert.deepEqual(isolated.requests, [{ key: frozen.idempotencyKey, body: frozen.payloadJson }]);
});

async function newPage(session, token = tokenA) {
  const page = await session.context.newPage();
  await page.goto(`/browser-test/checkout/${token}`);
  return page;
}

async function openCheckout(page, { addItem = false } = {}) {
  // The harness controls exist in server HTML before their handlers attach.
  await expect(page.locator('main[data-hydrated="true"]')).toBeVisible();
  if (addItem) await page.getByTestId("add-test-item").click();
  await page.getByTestId("open-checkout").click();
  await expect(page.getByRole("dialog")).toBeVisible();
}

async function submitOrder(page) {
  await page.getByRole("button", { name: "Place dine-in order" }).click();
  await expect(page.getByRole("heading", { name: "Order received", exact: true })).toBeVisible();
}

async function scopedId(page, token) {
  return page.evaluate(async (tableToken) => {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(tableToken));
    return btoa(String.fromCharCode(...new Uint8Array(digest)))
      .replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/u, "");
  }, token);
}

async function storageKey(page, token) {
  return `tabletap:dine-in-pending:v2:${await scopedId(page, token)}`;
}

async function readPrimary(page, token) {
  const key = await storageKey(page, token);
  return page.evaluate((storageKeyName) => {
    const value = localStorage.getItem(storageKeyName);
    return value === null ? null : JSON.parse(value);
  }, key);
}

async function readFallback(page, token) {
  const id = await scopedId(page, token);
  return page.evaluate((tableStorageId) => new Promise((resolve, reject) => {
    const request = indexedDB.open("tabletap-dine-in-recovery", 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains("terminal")) request.result.createObjectStore("terminal");
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const transaction = db.transaction("terminal", "readonly");
      const get = transaction.objectStore("terminal").get(tableStorageId);
      get.onsuccess = () => { resolve(get.result ?? null); db.close(); };
      get.onerror = () => { reject(get.error); db.close(); };
    };
  }), id);
}

async function seedRecords(page, token, primary, fallback) {
  const id = await scopedId(page, token);
  const key = `tabletap:dine-in-pending:v2:${id}`;
  await page.evaluate(async ({ tableStorageId, storageKeyName, primaryRecord, fallbackRecord }) => {
    if (primaryRecord === null) localStorage.removeItem(storageKeyName);
    else localStorage.setItem(storageKeyName, JSON.stringify(primaryRecord));
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("tabletap-dine-in-recovery", 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains("terminal")) request.result.createObjectStore("terminal");
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
    await new Promise((resolve, reject) => {
      const transaction = db.transaction("terminal", "readwrite");
      const store = transaction.objectStore("terminal");
      if (fallbackRecord === null) store.delete(tableStorageId);
      else store.put(JSON.stringify(fallbackRecord), tableStorageId);
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
    db.close();
  }, { tableStorageId: id, storageKeyName: key, primaryRecord: primary, fallbackRecord: fallback });
}

async function injectFaults(page, faults) {
  await page.addInitScript((configuration) => {
    const disabledKey = "__clickmenu_browser_faults_disabled__";
    const faultDisabled = () => sessionStorage.getItem(disabledKey) === "1";
    window.__browserFaultCounts = { idbOpen: 0, idbRead: 0, idbDelete: 0, localRemove: 0 };
    const pendingPrefix = "tabletap:dine-in-pending:v2:";
    if (configuration.idbOpen) {
      const original = IDBFactory.prototype.open;
      IDBFactory.prototype.open = function (...args) {
        if (!faultDisabled()) {
          window.__browserFaultCounts.idbOpen++;
          throw new DOMException("Injected IndexedDB open failure", "UnknownError");
        }
        return original.apply(this, args);
      };
    }
    if (configuration.idbDelete > 0) {
      const original = IDBObjectStore.prototype.delete;
      IDBObjectStore.prototype.delete = function (...args) {
        if (this.name === "terminal" && !faultDisabled()) {
          window.__browserFaultCounts.idbDelete++;
          throw new DOMException("Injected IndexedDB delete failure", "UnknownError");
        }
        return original.apply(this, args);
      };
    }
    if (configuration.idbRead) {
      const original = IDBObjectStore.prototype.get;
      IDBObjectStore.prototype.get = function (...args) {
        if (this.name === "terminal" && !faultDisabled()) {
          window.__browserFaultCounts.idbRead++;
          throw new DOMException("Injected IndexedDB read failure", "UnknownError");
        }
        return original.apply(this, args);
      };
    }
    if (configuration.idbPut) {
      const original = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (value, key) {
        if (this.name === "terminal" && typeof value === "string" && value.includes('"state":"terminal-conflict"'))
          throw new DOMException("Injected IndexedDB write failure", "UnknownError");
        return original.call(this, value, key);
      };
    }
    if (configuration.localRead) {
      const original = Storage.prototype.getItem;
      Storage.prototype.getItem = function (key) {
        if (key.startsWith(pendingPrefix)) throw new DOMException("Injected localStorage read failure", "SecurityError");
        return original.call(this, key);
      };
    }
    if (configuration.localWrite) {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key.startsWith(pendingPrefix)) {
          let record;
          try { record = JSON.parse(value); } catch {}
          if (!configuration.terminalOnly || record?.state === "terminal-conflict")
            throw new DOMException("Injected localStorage write failure", "QuotaExceededError");
        }
        return original.call(this, key, value);
      };
    }
    if (configuration.localRemove > 0) {
      const original = Storage.prototype.removeItem;
      Storage.prototype.removeItem = function (key) {
        if (key.startsWith(pendingPrefix) && !faultDisabled()) {
          window.__browserFaultCounts.localRemove++;
          throw new DOMException("Injected localStorage removal failure", "QuotaExceededError");
        }
        return original.call(this, key);
      };
    }
    if (configuration.locks === "missing")
      Object.defineProperty(navigator, "locks", { configurable: true, value: null });
    if (configuration.locks === "rejected")
      Object.defineProperty(navigator, "locks", { configurable: true, value: { request: () => Promise.reject(new Error("Injected lock rejection")) } });
  }, faults);
}

function pendingRecord(token, key) {
  const payload = { tableToken: token, items: [item], claim: "a".repeat(64) };
  return { version: 2, state: "pending", idempotencyKey: key, payloadJson: JSON.stringify(payload) };
}

function cleanupRecord(action, token, key, orderId) {
  if (action === "abandon") return { ...pendingRecord(token, key), version: 3, state: "cleanup", action, orderId: null };
  return { version: 3, state: "cleanup", action, idempotencyKey: null, payloadJson: null, orderId };
}

async function waitUntilLockHeld(page, token) {
  const lockName = `tabletap:dine-in-submit:${await scopedId(page, token)}`;
  await page.evaluate((name) => {
    window.__testLockHeld = false;
    window.__releaseTestLock = null;
    window.__testLockPromise = navigator.locks.request(name, { mode: "exclusive" }, () => new Promise((resolve) => {
      window.__testLockHeld = true;
      window.__releaseTestLock = resolve;
    }));
  }, lockName);
  await expect.poll(() => page.evaluate(() => window.__testLockHeld)).toBe(true);
  return async () => page.evaluate(() => window.__releaseTestLock?.());
}

async function observeQueuedExclusiveTableLock(page, token) {
  const lockName = `tabletap:dine-in-submit:${await scopedId(page, token)}`;
  await page.evaluate((expectedName) => {
    const lockManager = navigator.locks;
    const originalRequest = lockManager.request.bind(lockManager);
    let resolveQueued;
    let rejectQueued;
    window.__queuedTableLock = false;
    window.__waitForQueuedTableLock = () => new Promise((resolve, reject) => {
      if (window.__queuedTableLock) resolve();
      else {
        const timeout = window.setTimeout(() => rejectQueued?.(new Error("Timed out waiting for a queued exclusive table lock.")), 5_000);
        resolveQueued = () => { window.clearTimeout(timeout); resolve(); };
        rejectQueued = (error) => { window.clearTimeout(timeout); reject(error); };
      }
    });
    Object.defineProperty(lockManager, "request", {
      configurable: true,
      value(name, options, callback) {
        const result = originalRequest(name, options, callback);
        if (name === expectedName && options?.mode === "exclusive") {
          void lockManager.query().then(({ pending }) => {
            if (pending.some((entry) => entry.name === expectedName && entry.mode === "exclusive")) {
              window.__queuedTableLock = true;
              resolveQueued?.();
            }
          }).catch((error) => rejectQueued?.(error));
        }
        return result;
      },
    });
  }, lockName);
}

async function assertLockReleased(page, token) {
  const lockName = `tabletap:dine-in-submit:${await scopedId(page, token)}`;
  assert.equal(await page.evaluate((name) => navigator.locks.request(name, { mode: "exclusive" }, () => true), lockName), true);
}

for (const [saved, language, direction, dish] of [
  [null, "en", "ltr", "Synthetic sandwich"],
  ["fr", "fr", "ltr", "Sandwich test"],
  ["ar", "ar", "rtl", "ساندويتش تجريبي"],
  ["invalid", "en", "ltr", "Synthetic sandwich"],
]) {
  test(`server and hydrated table menu agree for locale cookie ${saved}`, async ({ isolated }) => {
    if (saved) await isolated.context.addCookies([{ name: "clickmenu-language", value: saved, url: baseURL }]);
    const page = await isolated.context.newPage();
    const response = await page.goto(`/t/${tokenA}`);
    const html = await response.text();
    assert.match(html, new RegExp(`<html[^>]* lang="${language}" dir="${direction}"`));
    assert.ok(html.includes(`>${dish}<`));
    await expect(page.getByRole("heading", { name: dish, exact: true })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", language);
    await expect(page.locator("html")).toHaveAttribute("dir", direction);
  });
}

test("admin session errors follow legacy locale migration and language changes without refetching", async ({ isolated }) => {
  const page = await isolated.context.newPage();
  await page.addInitScript(() => localStorage.setItem("tabletap:admin-language", "fr"));
  let checks = 0;
  await page.route(new URL("/api/me", baseURL).href, (route) => {
    checks++;
    return route.fulfill(checks === 1 ? { status: 503 } : { json: { user: null } });
  });
  const response = await page.goto("/admin/login");
  assert.match(await response.text(), /<html[^>]* lang="en" dir="ltr"/u);
  const alert = page.getByRole("main").getByRole("alert");
  await expect(alert).toHaveText("Impossible de vérifier votre connexion. Réessayez.");
  const language = page.locator("[data-admin-root] header select");
  await language.selectOption("ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(alert).toHaveText("تعذّر التحقق من تسجيل دخولك. حاول مرة أخرى.");
  await language.selectOption("en");
  await expect(alert).toHaveText("We could not check your sign-in. Please try again.");
  assert.equal(checks, 1);
  await page.reload();
  await expect(page.locator('input[type="password"]')).toBeVisible();
  await expect(alert).toHaveCount(0);
  assert.equal(checks, 2);
  isolated.assertIsolated();
});

test("carries forward legacy locale, switches language and keeps separate admin direction", async ({ isolated }) => {
  await isolated.context.addCookies([{ name: "clickmenu-admin-language", value: "fr", url: baseURL }]);
  const page = await isolated.context.newPage();
  await page.addInitScript(() => localStorage.setItem("tabletap:language", "ar"));
  await page.route(new URL("/api/me", baseURL).href, (route) => route.fulfill({ json: { user: null } }));
  await page.route(new URL("/api/admin/catalog/review", baseURL).href, (route) => route.fulfill({ status: 401 }));
  await page.goto("/menu");
  await expect(page.getByRole("heading", { name: "ساندويتش تجريبي", exact: true })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.getByRole("combobox", { name: "اللغة" }).selectOption("fr");
  await expect(page.getByRole("heading", { name: "Sandwich test", exact: true })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  const reloaded = await page.reload();
  assert.match(await reloaded.text(), /<html[^>]* lang="fr" dir="ltr"/u);
  await page.getByRole("combobox", { name: "Langue" }).selectOption("ar");
  const tracking = await page.goto(`/track/${firstOrderId}`);
  assert.match(await tracking.text(), /<html[^>]* lang="ar" dir="rtl"/u);
  const admin = await page.goto("/admin/menu");
  assert.match(await admin.text(), /<html[^>]* lang="fr" dir="ltr"/u);
  await expect(page.locator("[data-admin-root]")).toHaveAttribute("lang", "fr");
  await page.goBack();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  isolated.assertIsolated();
});

async function photoEditor(isolated, { failUpload = false, loseSave = false, beforeSave, secondDish = false, reviewPost } = {}) {
  const page = await isolated.context.newPage();
  const imageId = "a".repeat(32);
  let catalog = {
    revision: 1, settings: { name: "Test menu", tagline: "", description: "", address: "", hours: "", publicUrl: "" },
    categories: [{ id: "test-food", name: { en: "Food", fr: "Plats", ar: "أطباق" } }],
    items: [{
      id: "test-product", category: "test-food", name: { en: "Test sandwich", fr: "Sandwich", ar: "ساندويتش" },
      description: { en: "", fr: "", ar: "" }, price: 1800, image: { kind: "uploaded", imageId },
      tags: [], dietaryFlags: [], available: true, options: [],
    }],
  };
  if (secondDish) catalog.items.push({ ...catalog.items[0], id: "other-dish", name: { en: "Other dish", fr: "", ar: "" } });
  let review = { revision: 1, reviewedRevision: null, reviewedAt: null };
  let reviewReads = 0;
  let catalogReads = 0;
  const requests = [];
  const mock = (path, response) => page.route(new URL(path, baseURL).href, (route) => route.fulfill({ json: response }));
  await mock("/api/me", { user: { name: "Admin" } });
  await page.route(new URL("/api/admin/catalog/review", baseURL).href, async (route) => {
    if (route.request().method() === "GET") {
      reviewReads += 1;
      return route.fulfill({ json: review });
    }
    assert.ok(reviewPost, "Unexpected review POST");
    const status = await reviewPost();
    review = status === 409
      ? { revision: 2, reviewedRevision: null, reviewedAt: null }
      : { revision: 1, reviewedRevision: 1, reviewedAt: 1800000000000 };
    return route.fulfill({ status, json: review });
  });
  await page.route(new URL("/api/admin/catalog", baseURL).href, async (route) => {
    if (route.request().method() === "GET") {
      catalogReads += 1;
      return route.fulfill({ json: catalog });
    }
    const submitted = route.request().postDataJSON();
    requests.push(["save", submitted]);
    await beforeSave?.();
    catalog = { ...submitted, revision: submitted.revision + 1 };
    if (loseSave) {
      loseSave = false;
      return route.abort("failed");
    }
    return route.fulfill({ json: catalog });
  });
  await page.route(new URL(`/api/images/${imageId}`, baseURL).href, (route) => route.fulfill({ status: 404 }));
  let prematureRead = false;
  await page.route(new URL(`/api/images/${"b".repeat(32)}`, baseURL).href, (route) => {
    if (catalog.items[0].image?.imageId !== "b".repeat(32)) {
      prematureRead = true;
      return route.fulfill({ status: 404 });
    }
    return route.fulfill({ status: 200, contentType: "image/png", body: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2uoAAAAASUVORK5CYII=", "base64",
    ) });
  });
  await page.route(new URL("/api/admin/images", baseURL).href, (route) => {
    assert.equal(route.request().method(), "POST");
    const key = route.request().headers()["idempotency-key"];
    requests.push(["upload", key]);
    if (failUpload) {
      failUpload = false;
      return route.fulfill({ status: 503, json: { error: "Try the photo again." } });
    }
    return route.fulfill({ status: 201, json: { imageId: "b".repeat(32) } });
  });
  const menu = await page.goto("/admin/menu");
  assert.match(menu.headers()["content-security-policy"], /img-src [^;]*blob:/);
  await expect(page.getByRole("button", { name: "Edit", exact: true })).toHaveCount(secondDish ? 2 : 1);
  const choose = async (width = 4) => {
    const png = await page.evaluate((size) => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      return canvas.toDataURL("image/png").split(",")[1];
    }, width);
    await page.locator('input[type="file"]').setInputFiles({ name: "dish.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
    const preview = page.locator('img[src^="blob:"]');
    await expect(preview).toBeVisible();
    await expect.poll(() => preview.evaluate((image) => image.naturalWidth)).toBe(width);
  };
  const save = () => page.getByRole("button", { name: "Save changes", exact: true }).click();
  return { page, requests, choose, save, reviewReads: () => reviewReads, catalogReads: () => catalogReads, checkReads: () => assert.equal(prematureRead, false) };
}

test("discarding a reopened new dish keeps its staged photo out of later saves", async ({ isolated }) => {
  const { page, requests, choose, save } = await photoEditor(isolated);
  await page.getByRole("button", { name: "Add dish", exact: true }).click();
  await choose();
  await page.getByLabel(/Dish name/i).fill("Unsaved photo dish");
  const price = page.locator('input[inputmode="decimal"]').first();
  await price.fill("1.2345");
  await price.press("Tab");
  await expect(price).toHaveAttribute("aria-invalid", "true");
  await page.getByRole("button", { name: "Done editing", exact: true }).first().click();
  const editButtons = page.getByRole("button", { name: "Edit", exact: true });
  await expect(editButtons).toHaveCount(2);
  await editButtons.last().click();
  await expect(page.getByLabel(/Dish name/i)).toHaveValue("Unsaved photo dish");
  await expect(price).toHaveValue("1.2345");
  await expect(page.locator('img[src^="blob:"]')).toBeVisible();
  assert.deepEqual(requests, []);
  await page.getByRole("button", { name: "Discard dish edits", exact: true }).click();
  await expect(page.getByRole("button", { name: "Edit", exact: true })).toHaveCount(1);
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByLabel(/Dish name/i).fill("Updated sandwich");
  await save();
  await expect.poll(() => requests.length).toBe(1);
  await expect(page.getByText("Your menu is saved. Customers can see the latest version.")).toBeVisible();
  assert.equal(requests[0][0], "save");
  assert.equal(requests[0][1].items.length, 1);
  assert.equal(requests[0][1].items[0].name.en, "Updated sandwich");
  assert.equal(requests[0][1].items[0].image.imageId, "a".repeat(32));
  isolated.assertIsolated();
});

test("discard after saving a new dish in its open editor keeps the saved dish", async ({ isolated }) => {
  const { page, requests, save } = await photoEditor(isolated);
  await page.getByRole("button", { name: "Add dish", exact: true }).click();
  await page.getByLabel(/Dish name/i).fill("Newly saved dish");
  await save();
  await expect(page.getByText("Your menu is saved. Customers can see the latest version.")).toBeVisible();
  await page.getByLabel(/Dish name/i).fill("Unwanted edit");
  await page.getByRole("button", { name: "Discard dish edits", exact: true }).click();
  await expect(page.getByRole("strong").filter({ hasText: "Newly saved dish" })).toBeVisible();
  await expect(page.getByText("Unwanted edit", { exact: true })).toHaveCount(0);
  assert.deepEqual(requests.map(([kind]) => kind), ["save"]);
  isolated.assertIsolated();
});

test("discard restores the prior draft of an already saved dish", async ({ isolated }) => {
  const { page, requests, choose, save } = await photoEditor(isolated);
  const edit = page.getByRole("button", { name: "Edit", exact: true });
  await edit.click();
  await page.getByLabel(/Dish name/i).fill("Earlier draft");
  await page.getByRole("button", { name: "Done editing", exact: true }).first().click();
  await edit.click();
  await page.getByLabel(/Dish name/i).fill("Unwanted draft");
  await choose();
  await page.getByRole("button", { name: "Discard dish edits", exact: true }).click();
  await save();
  await expect(page.getByText("Your menu is saved. Customers can see the latest version.")).toBeVisible();
  assert.deepEqual(requests.map(([kind]) => kind), ["save"]);
  assert.equal(requests[0][1].items[0].name.en, "Earlier draft");
  assert.equal(requests[0][1].items[0].image.imageId, "a".repeat(32));
  isolated.assertIsolated();
});

test("staged replacement supersedes only its own invalid photo URL", async ({ isolated }) => {
  const { page, requests, choose, save } = await photoEditor(isolated, { secondDish: true });
  const edit = page.getByRole("button", { name: "Edit", exact: true });
  const setLink = async (url) => {
    if (!await page.getByRole("textbox", { name: "Photo link" }).isVisible())
      await page.getByRole("button", { name: "Use a link instead" }).click();
    await page.getByRole("textbox", { name: "Photo link" }).fill(url);
  };
  await edit.last().click();
  await setLink("bad-other-url");
  await page.getByRole("button", { name: "Done editing", exact: true }).first().click();
  await edit.first().click();
  await setLink("bad-replaced-url");
  await choose();
  await save();
  await expect(page.getByRole("alert").filter({ hasText: /image|photo/i })).toBeVisible();
  assert.deepEqual(requests, []);
  await page.getByRole("button", { name: "Done editing", exact: true }).first().click();
  await edit.last().click();
  await setLink("");
  await save();
  await expect.poll(() => requests.map(([kind]) => kind)).toEqual(["upload", "save"]);
  assert.deepEqual(requests[1][1].items.map(({ image }) => image), [{ kind: "uploaded", imageId: "b".repeat(32) }, null]);
  isolated.assertIsolated();
});

for (const status of [200, 409]) {
  test(`price review ${status} refreshes status without losing newer drafts`, async ({ isolated }) => {
    const pending = Promise.withResolvers();
    const started = Promise.withResolvers();
    const { page, requests, choose, reviewReads, catalogReads } = await photoEditor(isolated, {
      reviewPost() { started.resolve(); return pending.promise; },
    });
    const initialCatalogReads = catalogReads();
    const initialReviewReads = reviewReads();
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "I checked every TND price" }).click();
    await started.promise;
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await page.getByLabel(/Dish name/i).fill("Changed during review");
    await choose();
    pending.resolve(status);
    await expect.poll(reviewReads).toBeGreaterThan(initialReviewReads);
    await expect(page.locator('img[src^="blob:"]')).toBeVisible();
    await expect(page.getByLabel(/Dish name/i)).toHaveValue("Changed during review");
    await page.getByRole("button", { name: "Done editing", exact: true }).first().click();
    if (status === 409) {
      await expect(page.getByText("The saved catalog changed. Reload and try again.")).toBeVisible();
      page.once("dialog", (dialog) => dialog.dismiss());
      await page.getByRole("button", { name: "Reload saved menu" }).click();
      await expect(page.getByRole("strong").filter({ hasText: "Changed during review" })).toBeVisible();
    } else {
      await expect(page.getByText("TND price check recorded.")).toBeVisible();
    }
    assert.equal(catalogReads(), initialCatalogReads);
    assert.deepEqual(requests, []);
    isolated.assertIsolated();
  });
}

test("discard after reopening during save keeps the committed photo and a clean menu", async ({ isolated }) => {
  const pending = Promise.withResolvers();
  const { page, choose, requests, save } = await photoEditor(isolated, { beforeSave: () => pending.promise });
  const edit = page.getByRole("button", { name: "Edit", exact: true });
  const preview = page.locator('img[src^="blob:"]');
  const savedPhoto = page.locator(`img[src="/api/images/${"b".repeat(32)}"]`);
  await edit.click();
  await choose();
  await save();
  await expect.poll(() => requests.map(([kind]) => kind)).toEqual(["upload", "save"]);
  await page.getByRole("button", { name: "Done editing", exact: true }).first().click();
  await edit.click();
  await expect(preview).toBeVisible();
  pending.resolve();
  await expect(savedPhoto).toBeVisible();
  await page.getByRole("button", { name: "Discard dish edits" }).click();
  await expect(savedPhoto).toBeVisible();
  await expect(page.getByRole("button", { name: "Saved", exact: true })).toBeDisabled();
  await edit.click();
  await expect(preview).toHaveCount(0);
  await expect(savedPhoto).toBeVisible();
  await page.getByLabel(/Dish name/i).fill("Later name edit");
  await save();
  await expect.poll(() => requests.map(([kind]) => kind)).toEqual(["upload", "save", "save"]);
  assert.equal(requests[2][1].items[0].name.en, "Later name edit");
  assert.deepEqual(requests[2][1].items[0].image, { kind: "uploaded", imageId: "b".repeat(32) });
  isolated.assertIsolated();
});

test("discard keeps the newer dish and photo present when reopened during an earlier save", async ({ isolated }) => {
  const pending = Promise.withResolvers();
  const { page, choose, requests, save } = await photoEditor(isolated, { beforeSave: () => pending.promise });
  const edit = page.getByRole("button", { name: "Edit", exact: true });
  await edit.click();
  await choose();
  await save();
  await expect.poll(() => requests.map(([kind]) => kind)).toEqual(["upload", "save"]);
  await page.getByLabel(/Dish name/i).fill("Newer reopening draft");
  await choose(5);
  await page.getByRole("button", { name: "Done editing", exact: true }).first().click();
  await edit.click();
  await expect(page.getByLabel(/Dish name/i)).toHaveValue("Newer reopening draft");
  await page.getByLabel(/Dish name/i).fill("Discard this later edit");
  await choose(6);
  pending.resolve();
  await expect(page.getByRole("button", { name: "Discard dish edits" })).toBeEnabled();
  await page.getByRole("button", { name: "Discard dish edits" }).click();
  await edit.click();
  await expect(page.getByLabel(/Dish name/i)).toHaveValue("Newer reopening draft");
  await expect.poll(() => page.locator('img[src^="blob:"]').evaluate((image) => image.naturalWidth)).toBe(5);
  await save();
  await expect.poll(() => requests.map(([kind]) => kind)).toEqual(["upload", "save", "upload", "save"]);
  assert.notEqual(requests[2][1], requests[0][1]);
  assert.equal(requests[3][1].items[0].name.en, "Newer reopening draft");
  isolated.assertIsolated();
});

test("replacement previews locally and uploads only after valid price and catalog checks", async ({ isolated }) => {
  const { page, requests, choose, save, checkReads } = await photoEditor(isolated);
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await choose();
  await page.locator('input[inputmode="decimal"]').first().fill("1.2345");
  await save();
  await expect(page.locator('input[inputmode="decimal"]').first()).toHaveAttribute("aria-invalid", "true");
  assert.deepEqual(requests, []);
  await page.locator('input[inputmode="decimal"]').first().fill("1.800");
  await save();
  await expect.poll(() => requests.length).toBe(2);
  assert.deepEqual(requests.map(([kind]) => kind), ["upload", "save"]);
  assert.deepEqual(requests[1][1].items[0].image, { kind: "uploaded", imageId: "b".repeat(32) });
  await expect(page.locator('img[src^="blob:"]')).toHaveCount(0);
  await expect(page.locator(`img[src="/api/images/${"b".repeat(32)}"]`)).toBeVisible();
  checkReads();
  isolated.assertIsolated();
});

test("retry reuses the upload key and recovers a committed catalog after a lost response", async ({ isolated }) => {
  const { page, requests, choose, save } = await photoEditor(isolated, { failUpload: true, loseSave: true });
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await choose();
  await save();
  await expect(page.getByText("Try the photo again.", { exact: true })).toBeVisible();
  await save();
  await expect.poll(() => requests.length).toBe(3);
  await expect(page.getByRole("alert").filter({ hasText: /failed|load|save/i })).toBeVisible();
  await save();
  await expect(page.locator('img[src^="blob:"]')).toHaveCount(0);
  assert.deepEqual(requests.map(([kind]) => kind), ["upload", "upload", "save"]);
  assert.equal(requests[0][1], requests[1][1]);
});

test("opens checkout from the registered table menu and submits the selected dish", { tag: "@workflow" }, async ({ isolated }) => {
  const page = await isolated.context.newPage();
  let submitted;
  await page.route(new URL("/api/dine-in/orders", baseURL).href, async (route) => {
    submitted = route.request().postDataJSON();
    await route.fulfill({ status: 201, json: { orderId: firstOrderId, trackingToken, status: "pending", createdAt: 1_800_000_000_000 } });
  });
  await page.goto(`/t/${tokenA}`);
  await page.getByRole("button", { name: "Add Synthetic sandwich", exact: true }).click();
  await page.getByRole("button", { name: /View order/i }).last().click();
  await submitOrder(page);
  assert.deepEqual(submitted.items, [item]);
  assert.equal(submitted.tableToken, tokenA);
  isolated.assertIsolated();
});

test("keeps the exact request until acknowledgment and recovers the original receipt after reload", { tag: "@workflow" }, async ({ isolated }) => {
  const page = await newPage(isolated);
  await openCheckout(page, { addItem: true });
  // Exercise receipt recovery after the initial pending-operation read.
  await expect(page.getByTestId("pending-state")).toHaveText("none");
  await expect(page.getByRole("button", { name: "Place dine-in order" })).toBeEnabled();
  const name = page.getByLabel(/Your name/i);
  const notes = page.getByLabel(/Anything we should know/i);
  await name.fill("Synthetic guest");
  await notes.fill("Synthetic note");
  await expect(name).toHaveValue("Synthetic guest");
  await expect(notes).toHaveValue("Synthetic note");
  await submitOrder(page);

  const original = await readPrimary(page, tokenA);
  assert.equal(original.state, "pending");
  assert.equal(original.payloadJson, isolated.requests[0].body);
  assert.equal(original.idempotencyKey, isolated.requests[0].key);
  assert.match(original.payloadJson, /Synthetic guest/u);
  assert.match(original.payloadJson, /Synthetic note/u);
  assert.equal(original.payloadJson.includes(trackingToken), false);

  // Simulate losing the saved capability. Recovery must keep the original key.
  await page.evaluate(id => localStorage.removeItem("tabletap:order-tracking:v1:" + id), firstOrderId);
  await page.reload();
  await expect(page.getByTestId("pending-state")).toHaveText("retryable");
  await openCheckout(page);
  const retryRequest = isolated.nextRequest();
  await page.getByRole("button", { name: "Retry the same order" }).click();
  const replay = await retryRequest;
  assert.deepEqual(replay, isolated.requests[0]);
  await expect(page.getByRole("heading", { name: "Order received", exact: true })).toBeVisible();
  await expect(page.getByText(trackingToken, { exact: true })).toHaveCount(0);
  assert.equal((await readPrimary(page, tokenA)).payloadJson, original.payloadJson);

  await page.getByRole("button", { name: "I saved the tracking link" }).click();
  await expect(page.getByText(/Retry details were removed/u)).toBeVisible();
  const completed = await readPrimary(page, tokenA);
  assert.deepEqual(completed, { version: 2, state: "completed", orderId: firstOrderId });
  assert.equal(JSON.stringify(completed).includes("Synthetic guest"), false);
  assert.equal(JSON.stringify(completed).includes("Synthetic note"), false);
  assert.equal(JSON.stringify(completed).includes(trackingToken), false);
  const trackingKey = `tabletap:order-tracking:v1:${firstOrderId}`;
  const savedTracking = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), trackingKey);
  assert.deepEqual(savedTracking, { orderId: firstOrderId, token: trackingToken });
  assert.equal(await readFallback(page, tokenA), null);

  await page.route(`**/api/dine-in/orders/${firstOrderId}/tracking`, async (route) => {
    assert.equal(route.request().headers().authorization, `Bearer ${trackingToken}`);
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      orderReference: firstOrderId.slice(0, 8).toUpperCase(), status: "completed", updatedAt: 1_800_000_000_000,
    }) });
  });
  await page.goto(`/track/${firstOrderId}`);
  await expect(page.getByText("Order complete", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText("Order complete", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Forget this order on this browser" }).click();
  assert.equal(await page.evaluate((key) => localStorage.getItem(key), trackingKey), null);
  isolated.assertIsolated();
});

test("shows a neutral dish placeholder without requesting a fake image URL", async ({ isolated }) => {
  const page = await newPage(isolated);
  const imageRequests = [];
  page.on("request", (request) => {
    if (/\.(?:jpe?g|png|webp)(?:\?|$)/iu.test(request.url())) imageRequests.push(request.url());
  });

  const placeholder = page.getByTestId("dish-photo-placeholder").getByRole("img");
  await expect(placeholder).toHaveAttribute("aria-label", "Synthetic sandwich");
  await expect(page.getByTestId("dish-photo-placeholder").locator("img")).toHaveCount(0);
  assert.deepEqual(imageRequests, []);
  isolated.assertIsolated();
});

test("claimless stored checkout cannot be replayed", async ({ isolated }) => {
  const page = await newPage(isolated);
  const old = pendingRecord(tokenA, Buffer.alloc(32, 9).toString("base64url"));
  old.payloadJson = JSON.stringify({ tableToken: tokenA, items: [item] });
  await seedRecords(page, tokenA, old, null);
  await page.reload();
  await openCheckout(page);
  await expect(page.getByTestId("pending-state")).toHaveText("terminal-conflict");
  await expect(page.getByRole("button", { name: "Retry the same order" })).toBeDisabled();
  await page.getByRole("button", { name: /Abandon this attempt/ }).click();
  await expect(page.getByTestId("pending-state")).toHaveText("none");
  assert.equal(isolated.requests.length, 0);
  isolated.assertIsolated();
});

test("serializes a competing same-table submission and reuses the first operation", async ({ isolated }) => {
  const operation = pendingRecord(tokenA, Buffer.alloc(32, 9).toString("base64url"));
  const first = await newPage(isolated);
  await seedRecords(first, tokenA, operation, null);
  await first.reload();
  await openCheckout(first);
  await expect(first.getByTestId("pending-state")).toHaveText("retryable");

  const second = await newPage(isolated);
  await openCheckout(second);
  await expect(second.getByTestId("pending-state")).toHaveText("retryable");
  assert.deepEqual(await readPrimary(first, tokenA), await readPrimary(second, tokenA));

  let releaseResponse;
  let firstRequestArrived;
  const firstArrived = new Promise((resolve) => { firstRequestArrived = resolve; });
  isolated.setResponder(async (_request, index) => {
    if (index === 0) {
      firstRequestArrived();
      await new Promise((resolve) => { releaseResponse = resolve; });
      return { status: 201, body: { orderId: firstOrderId, trackingToken, status: "pending", createdAt: 1_800_000_000_000 } };
    }
    return { status: 200, body: { orderId: firstOrderId, trackingToken, status: "pending", createdAt: 1_800_000_000_000 } };
  });
  const firstWaiter = isolated.nextRequest();
  await first.getByRole("button", { name: "Retry the same order" }).click();
  try {
    const requestA = await firstWaiter;
    await firstArrived;
    assert.equal(requestA.key, operation.idempotencyKey);
    assert.equal(requestA.body, operation.payloadJson);

    await observeQueuedExclusiveTableLock(second, tokenA);
    const secondWaiter = isolated.nextRequest();
    await second.getByRole("button", { name: "Retry the same order" }).click();
    await second.evaluate(() => window.__waitForQueuedTableLock());
    assert.equal(await second.evaluate(() => window.__queuedTableLock), true);
    assert.equal(isolated.requests.length, 1);
    assert.deepEqual(isolated.requests[0], requestA);

    releaseResponse();
    const requestB = await secondWaiter;
    assert.deepEqual(requestB, requestA);
    await expect(first.getByRole("heading", { name: "Order received", exact: true })).toBeVisible();
    await expect(second.getByRole("heading", { name: "Order received", exact: true })).toBeVisible();
    assert.equal(isolated.requests.length, 2);
    assert.deepEqual(isolated.requests[0], requestA);
    assert.deepEqual(isolated.requests[1], requestA);

    const lockName = `tabletap:dine-in-submit:${await scopedId(first, tokenA)}`;
    assert.equal(await first.evaluate((name) => navigator.locks.request(name, { mode: "exclusive" }, () => true), lockName), true);
    isolated.assertIsolated();
  } finally {
    releaseResponse?.();
  }
});

test("different table tokens use independent real browser locks", async ({ isolated }) => {
  const first = await newPage(isolated, tokenA);
  const second = await newPage(isolated, tokenB);
  const release = await waitUntilLockHeld(first, tokenA);
  await openCheckout(second, { addItem: true });
  const pendingRequest = isolated.nextRequest();
  await second.getByRole("button", { name: "Place dine-in order" }).click();
  const submitted = await pendingRequest;
  assert.equal(JSON.parse(submitted.body).tableToken, tokenB);
  release();
  await assertLockReleased(first, tokenA);
  await assertLockReleased(second, tokenB);
  isolated.assertIsolated();
});

test("a real storage event causes the other tab to re-read pending state without exposing a receipt", async ({ isolated }) => {
  const first = await newPage(isolated);
  const second = await newPage(isolated);
  await openCheckout(first);
  await openCheckout(second, { addItem: true });
  await submitOrder(second);
  await expect(first.getByText("Your previous submission may have reached the café.")).toBeVisible();
  await expect(first.getByTestId("pending-state")).toHaveText("retryable");
  await expect(first.getByText(trackingToken, { exact: true })).toHaveCount(0);
  assert.equal(isolated.requests.length, 1);
  isolated.assertIsolated();
});

test("a stale abandonment waiting for the browser lock cannot delete a newer pending operation", async ({ isolated }) => {
  isolated.setResponder(async () => ({ status: 409, body: { code: "idempotency_conflict" } }));
  const first = await newPage(isolated);
  const second = await newPage(isolated);
  await openCheckout(first, { addItem: true });
  await first.getByRole("button", { name: "Place dine-in order" }).click();
  await expect(first.getByRole("button", { name: /Abandon this attempt/u })).toBeVisible();

  const release = await waitUntilLockHeld(second, tokenA);
  await first.getByRole("button", { name: /Abandon this attempt/u }).click();
  const newerKey = Buffer.alloc(32, 9).toString("base64url");
  const newer = pendingRecord(tokenA, newerKey);
  await second.evaluate(async ({ record, token }) => {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
    const id = btoa(String.fromCharCode(...new Uint8Array(digest))).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/u, "");
    localStorage.setItem(`tabletap:dine-in-pending:v2:${id}`, JSON.stringify(record));
  }, { record: newer, token: tokenA });
  await release();
  await expect(first.getByTestId("pending-state")).toHaveText("retryable");
  assert.deepEqual(await readPrimary(first, tokenA), newer);
  assert.equal(isolated.requests.length, 1);
  isolated.assertIsolated();
});

test("a stale start-new-order action cannot clear another order's newer pending record", async ({ isolated }) => {
  const pageA = await newPage(isolated);
  const pageB = await newPage(isolated);
  await openCheckout(pageA, { addItem: true });
  await submitOrder(pageA);
  await pageA.getByRole("button", { name: "I saved the tracking link" }).click();
  await expect(pageA.getByTestId("pending-state")).toHaveText("completed");

  const release = await waitUntilLockHeld(pageB, tokenA);
  await pageA.getByRole("button", { name: "Order something else" }).click();
  const newerKey = Buffer.alloc(32, 11).toString("base64url");
  const newer = pendingRecord(tokenA, newerKey);
  await pageB.evaluate(async ({ record, token }) => {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
    const id = btoa(String.fromCharCode(...new Uint8Array(digest))).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/u, "");
    localStorage.setItem(`tabletap:dine-in-pending:v2:${id}`, JSON.stringify(record));
  }, { record: newer, token: tokenA });
  await release();
  await expect(pageA.getByTestId("pending-state")).toHaveText("retryable");
  assert.deepEqual(await readPrimary(pageA, tokenA), newer);
  isolated.assertIsolated();
});

for (const action of ["abandon", "new-order"]) {
  test(`real IndexedDB resumes ${action} cleanup after repeated interrupted tombstone promotion`, async ({ isolated }) => {
    const page = await newPage(isolated);
    const operationKey = Buffer.alloc(32, action === "abandon" ? 12 : 13).toString("base64url");
    const initial = null;
    const marker = cleanupRecord(action, tokenA, operationKey, firstOrderId);
    await seedRecords(page, tokenA, initial, marker);
    assert.equal(await readPrimary(page, tokenA), null);
    assert.equal(await readFallback(page, tokenA), JSON.stringify(marker));
    const unrelatedKey = Buffer.alloc(32, 14).toString("base64url");
    await seedRecords(page, tokenB, pendingRecord(tokenB, unrelatedKey), null);
    await injectFaults(page, { idbDelete: 2 });
    await page.reload();
    assert.ok((await page.evaluate(() => window.__browserFaultCounts.idbDelete)) > 0, "IndexedDB delete fault injection must run.");
    await expect(page.getByTestId("pending-state")).toHaveText("unknown");
    assert.deepEqual(await readPrimary(page, tokenA), marker);
    assert.equal(await readFallback(page, tokenA), JSON.stringify(marker));

    await page.reload();
    await expect(page.getByTestId("pending-state")).toHaveText("unknown");
    assert.deepEqual(await readPrimary(page, tokenA), marker);
    assert.equal(await readFallback(page, tokenA), JSON.stringify(marker));

    await page.evaluate(() => sessionStorage.setItem("__clickmenu_browser_faults_disabled__", "1"));
    await page.reload();
    await expect(page.getByTestId("pending-state")).toHaveText("none");
    assert.equal(await readPrimary(page, tokenA), null);
    assert.equal(await readFallback(page, tokenA), null);
    assert.equal((await readPrimary(page, tokenB)).idempotencyKey, unrelatedKey);
    isolated.assertIsolated();
  });
}

for (const action of ["abandon", "new-order"]) {
test(`real localStorage primary-tombstone deletion failure resumes ${action} after reload`, async ({ isolated }) => {
  const page = await newPage(isolated);
  const operationKey = Buffer.alloc(32, 15).toString("base64url");
  const marker = cleanupRecord(action, tokenA, operationKey, firstOrderId);
  await seedRecords(page, tokenA, marker, marker);
  await injectFaults(page, { localRemove: 1 });
  await page.reload();
  assert.ok((await page.evaluate(() => window.__browserFaultCounts.localRemove)) > 0, "localStorage delete fault injection must run.");
  await expect(page.getByTestId("pending-state")).toHaveText("unknown");
  assert.deepEqual(await readPrimary(page, tokenA), marker);
  assert.equal(await readFallback(page, tokenA), null);
  await page.evaluate(() => sessionStorage.setItem("__clickmenu_browser_faults_disabled__", "1"));
  await page.reload();
  await expect(page.getByTestId("pending-state")).toHaveText("none");
  assert.equal(await readPrimary(page, tokenA), null);
  await assertLockReleased(page, tokenA);
  isolated.assertIsolated();
});
}

test("mismatched real-browser tombstones remain blocked and unchanged", async ({ isolated }) => {
  const page = await newPage(isolated);
  const keyA = Buffer.alloc(32, 16).toString("base64url");
  const keyB = Buffer.alloc(32, 17).toString("base64url");
  const primary = cleanupRecord("abandon", tokenA, keyA, null);
  const fallback = cleanupRecord("abandon", tokenA, keyB, null);
  await seedRecords(page, tokenA, primary, fallback);
  await page.reload();
  await expect(page.getByTestId("pending-state")).toHaveText("unknown");
  assert.deepEqual(await readPrimary(page, tokenA), primary);
  assert.equal(await readFallback(page, tokenA), JSON.stringify(fallback));
  isolated.assertIsolated();
});

test("IndexedDB open and localStorage read failures fail closed without a request", async ({ isolated }) => {
  const page = await newPage(isolated);
  await injectFaults(page, { idbOpen: true });
  await page.reload();
  assert.ok((await page.evaluate(() => window.__browserFaultCounts.idbOpen)) > 0, "IndexedDB open fault injection must run.");
  await expect(page.getByTestId("pending-state")).toHaveText("unknown");
  await openCheckout(page, { addItem: true });
  await expect(page.getByRole("button", { name: "Place dine-in order" })).toHaveCount(0);
  assert.equal(isolated.requests.length, 0);
  await assertLockReleased(page, tokenA);

  const second = await isolated.context.newPage();
  await second.addInitScript(() => {
    const original = Storage.prototype.getItem;
    Storage.prototype.getItem = function (key) {
      if (key.startsWith("tabletap:dine-in-pending:v2:")) throw new DOMException("read denied", "SecurityError");
      return original.call(this, key);
    };
  });
  await second.goto(`/browser-test/checkout/${tokenA}`);
  await expect(second.getByTestId("pending-state")).toHaveText("unknown");
  assert.equal(isolated.requests.length, 0);

  const third = await isolated.context.newPage();
  await third.addInitScript(() => {
    const original = IDBObjectStore.prototype.get;
    IDBObjectStore.prototype.get = function (...args) {
      if (this.name === "terminal") throw new DOMException("read denied", "UnknownError");
      return original.apply(this, args);
    };
  });
  await third.goto(`/browser-test/checkout/${tokenB}`);
  await expect(third.getByTestId("pending-state")).toHaveText("unknown");
  assert.equal(isolated.requests.length, 0);
  isolated.assertIsolated();
});

test("localStorage pending-write failure prevents the order API request", async ({ isolated }) => {
  const page = await newPage(isolated);
  await page.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith("tabletap:dine-in-pending:v2:")) throw new DOMException("quota", "QuotaExceededError");
      return original.call(this, key, value);
    };
  });
  await page.reload();
  await expect(page.getByTestId("pending-state")).toHaveText("none");
  await openCheckout(page, { addItem: true });
  await page.getByRole("button", { name: "Place dine-in order" }).click();
  await expect(page.getByTestId("pending-state")).toHaveText("unknown");
  assert.equal(isolated.requests.length, 0);
  isolated.assertIsolated();
});

test("terminal localStorage and IndexedDB write failures remain blocked without another request", async ({ isolated }) => {
  isolated.setResponder(async () => ({ status: 409, body: { code: "idempotency_conflict" } }));
  const page = await newPage(isolated);
  await page.addInitScript(() => {
    const originalSet = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith("tabletap:dine-in-pending:v2:") && JSON.parse(value).state === "terminal-conflict")
        throw new DOMException("quota", "QuotaExceededError");
      return originalSet.call(this, key, value);
    };
    const originalPut = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      if (this.name === "terminal" && typeof value === "string" && value.includes('"state":"terminal-conflict"'))
        throw new DOMException("disk full", "QuotaExceededError");
      return originalPut.call(this, value, key);
    };
  });
  await page.reload();
  await expect(page.getByTestId("pending-state")).toHaveText("none");
  await openCheckout(page, { addItem: true });
  await page.getByRole("button", { name: "Place dine-in order" }).click();
  await expect(page.getByTestId("pending-state")).toHaveText("unknown");
  assert.equal(isolated.requests.length, 1);
  const retained = await readPrimary(page, tokenA);
  assert.equal(retained.state, "pending");
  const originalKey = retained.idempotencyKey;
  await expect(page.getByRole("button", { name: "Place dine-in order" })).toHaveCount(0);
  assert.equal((await readPrimary(page, tokenA)).idempotencyKey, originalKey);
  isolated.assertIsolated();
});

for (const mode of ["missing", "rejected"]) {
  test(`fails closed when browser Web Locks are ${mode}`, async ({ isolated }) => {
    const page = await newPage(isolated);
    await page.addInitScript((lockMode) => {
      if (lockMode === "missing") Object.defineProperty(navigator, "locks", { configurable: true, value: null });
      else Object.defineProperty(navigator, "locks", {
        configurable: true,
        value: { request: () => Promise.reject(new Error("lock rejected")) },
      });
    }, mode);
    await page.reload();
    await expect(page.getByTestId("pending-state")).toHaveText("unknown");
    assert.equal(isolated.requests.length, 0);
    isolated.assertIsolated();
  });
}
test("protected menu reads wait for staff authentication", async ({ isolated }) => {
  const page = await isolated.context.newPage();
  const session = Promise.withResolvers();
  const checking = Promise.withResolvers();
  await page.route("**/api/me", async route => {
    checking.resolve();
    await session.promise;
    await route.fulfill({ json: { user: null } });
  });
  await page.goto("/admin/menu");
  try {
    await checking.promise;
    await expect(page.getByText("Opening your restaurant workspace…")).toBeVisible();
    assert.equal(await page.locator("#tnd-price-review-title").count(), 0);
  } finally {
    session.resolve();
  }
  await expect(page).toHaveURL("/admin/login");
  isolated.assertIsolated();
});

test("admin order notes on desktop, mobile and Arabic", async ({ isolated }) => {
  const page = await isolated.context.newPage();
  const orderId = "5202d124-0000-4000-8000-000000000001";
  const endpoint = new URL("/api/admin/dine-in/orders", baseURL).href;
  const checkoutLine = { productName: "The green toast", quantity: 1, lineTotalMillimes: 20000 };
  const common = { orderId, customerName: "Camille", tableLabel: "Table 1", createdAt: "1797117660000", status: "pending", totalMillimes: 20000 };
  let notes = "Sans oignons, s’il vous plaît.";
  const mock = (path, json) => page.route(new URL(path, baseURL).href, (route) => route.fulfill({ json }));
  await mock("/api/me", { user: { name: "Staff" } });
  await mock("/api/admin/catalog", { revision: 0 });
  await mock("/api/admin/dine-in/orders/summary", {
    pendingCount: 1, preparingCount: 0, todayDoneOrderCount: 0, todayInKitchenTotalMillimes: 0, todayTotalMillimes: 0,
    latestPendingOrder: { orderId, createdAt: common.createdAt },
  });
  await page.route((url) => url.href.startsWith(endpoint + "?"), (route) => route.fulfill({ json: {
    orders: [{ ...common, session: true, locked: false, revision: 1, customerNotes: notes, items: [{ ...checkoutLine, options: [] }] }],
    pagination: { limit: 25, nextCursor: null },
  } }));
  await page.route(endpoint + "/" + orderId, (route) => route.fulfill({ json: {
    ...common, customerNotes: notes, subtotalMillimes: 20000,
    items: [{ ...checkoutLine, lineNumber: 1, unitPriceMillimes: 20000, options: [] }],
  } }));
  await isolated.context.addCookies([{ name: "clickmenu-admin-language", value: "fr", url: baseURL }]);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/admin/orders");
  const trigger = page.getByRole("button", { name: /Voir la commande pour/ });
  const ticket = page.locator("li").filter({ has: trigger }).last();
  await expect(ticket.getByText(notes, { exact: false })).toBeVisible();
  await trigger.focus();
  await page.keyboard.press("Enter");
  const drawer = page.getByRole("dialog");
  await expect(drawer.getByText(notes, { exact: false })).toBeVisible();
  await expect(drawer.getByRole("button", { name: "Fermer le détail de la commande" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(drawer.getByRole("button", { name: "Fermer le détail de la commande" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
  await expect(trigger).toBeFocused();

  const checkNote = async (scope, label, actionName) => {
    const noteLabel = scope.getByText(label, { exact: true });
    const body = noteLabel.locator("+ p");
    const action = actionName && scope.getByRole("button", { name: actionName }).first();
    await expect(body).toBeVisible();
    if (action) await expect(action).toBeVisible();
    assert.deepEqual(await body.evaluate((node) => ({
      text: node.textContent,
      wrapped: node.scrollWidth <= node.clientWidth,
      whitespace: getComputedStyle(node).whiteSpace,
      markup: node.childElementCount,
      border: getComputedStyle(node.parentElement.parentElement).borderInlineStartWidth,
    })), { text: notes, wrapped: true, whitespace: "pre-wrap", markup: 0, border: "2px" });
    const bounds = await body.boundingBox();
    if (action) assert.ok(bounds.y + bounds.height <= (await action.boundingBox()).y);
  };
  await page.setViewportSize({ width: 375, height: 812 });
  notes = "Sans oignons.\nServir séparément <b>merci</b>.\n" + "x".repeat(220);
  await page.reload();
  await checkNote(ticket, "Notes du client", /Confirmer la commande/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await trigger.click();
  await checkNote(drawer, "Notes du client");
  assert.ok(await drawer.evaluate((node) => node.scrollWidth <= node.clientWidth));

  for (const blank of [null, " \n "]) {
    notes = blank;
    await page.reload();
    await expect(trigger).toBeVisible();
    await expect(ticket.getByText("Notes du client", { exact: true })).toHaveCount(0);
    await trigger.click();
    await expect(drawer.getByRole("button", { name: "Fermer le détail de la commande" })).toBeVisible();
    await expect(drawer.getByText("Notes du client", { exact: true })).toHaveCount(0);
  }

  await isolated.context.addCookies([{ name: "clickmenu-admin-language", value: "ar", url: baseURL }]);
  await page.emulateMedia({ colorScheme: "dark" });
  notes = "من دون بصل\nالصلصة على الجانب";
  await page.reload();
  const rtlTrigger = page.getByRole("button", { name: /عرض الطلب/ });
  const rtlTicket = page.locator("li").filter({ has: rtlTrigger }).last();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await checkNote(rtlTicket, "ملاحظات الزبون", /تأكيد الطلب/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await rtlTrigger.click();
  await expect(drawer).toHaveAttribute("dir", "rtl");
  const rtlBody = drawer.getByText("ملاحظات الزبون", { exact: true }).locator("+ p");
  await expect(rtlBody).toBeVisible();
  assert.equal(await rtlBody.evaluate((node) => getComputedStyle(node).direction), "rtl");
  assert.ok(await drawer.evaluate((node) => node.scrollWidth <= node.clientWidth));
  isolated.assertIsolated();
});

for (const live of [false, true]) test(`passive Orders monitors 30 minutes, pauses and resumes (realtime ${live})`, async ({isolated}) => {
  const page = await isolated.context.newPage();
  await page.clock.install();
  let reads = 0, incoming = false, authorized = true;
  await page.route("**/api/me", route => route.fulfill({json:{user:authorized ? {name:"Staff"} : null}}));
  await page.route("**/api/realtime/auth", route => route.fulfill({json:{token:"fixture",channel:"staff"}}));
  await page.route("**/api/admin/catalog", route => route.fulfill({json:{revision:0}}));
  await page.route("**/api/admin/dine-in/orders/summary", route => route.fulfill({ json: {
    pendingCount: Number(incoming), preparingCount:0, todayDoneOrderCount:0, todayTotalMillimes:0,
    todayInKitchenTotalMillimes:0, latestPendingOrder:null, billRequests:[],
  }}));
  await page.route("**/api/admin/dine-in/orders?*", route => {
    reads++;
    return route.fulfill({json:{
      orders: incoming ? [{orderId:firstOrderId,session:true,locked:false,status:"pending",revision:1,
        createdAt:"1800000000000",customerName:null,customerNotes:null,tableLabel:"9",totalMillimes:2000,
        items:[{productName:"Passive tea",quantity:1,lineTotalMillimes:2000,options:[]}]}] : [],
      pagination:{limit:25,nextCursor:null},
    }});
  });
  await page.goto(live ? "/live/orders" : "/staff/orders");
  const status = page.getByText(live ? "Session connected" : "Session polling");
  await expect(status).toBeVisible();
  await expect.poll(() => reads).toBeGreaterThan(0);
  await page.clock.fastForward(310000);
  incoming = true;
  await page.clock.fastForward(live ? 61000 : 6000);
  await expect(page.getByText("Passive tea")).toBeVisible();
  const before = reads;
  await page.clock.fastForward(1500000);
  await expect.poll(() => reads).toBeGreaterThan(before);
  if (live) {
    await page.evaluate(() => window.setConnection("disconnected"));
    await expect(page.getByText("Session polling")).toBeVisible();
    incoming = false;
    await page.clock.fastForward(6000);
    await expect(page.getByText("Passive tea")).toHaveCount(0);
    incoming = true;
    await page.evaluate(() => window.setConnection("connected"));
    await expect(page.getByText("Passive tea")).toBeVisible();
    await expect(status).toBeVisible();
  }
  const hide = hidden => page.evaluate(value => {
    Object.defineProperty(document, "hidden", { configurable:true, value });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
  await hide(true);
  await expect(page.getByText("Monitoring paused")).toBeAttached();
  const paused = reads;
  await page.clock.fastForward(600000);
  assert.equal(reads,paused);
  await hide(false);
  await expect.poll(() => reads).toBeGreaterThan(paused);
  await expect(status).toBeVisible();
  if (live) {
    for (let i = 0; i < 2; i++) {
      await page.getByText("Leave board").click();
      await expect(page.getByText("Outside board")).toBeVisible();
      await page.getByText("Return to board").click();
      await expect(page.getByText("Passive tea")).toBeVisible();
    }
    assert.deepEqual(await page.evaluate(() => window.staffStats), {opened:2,closed:1,subscriptions:4});
    await page.getByText("Leave board").click();
    await expect(page.getByText("Outside board")).toBeVisible();
    await page.clock.fastForward(301000);
    await expect(page.getByText("Monitoring paused")).toBeVisible();
    await page.getByText("Return to board").click();
    await expect(status).toBeVisible();
    const closed = Promise.withResolvers()
    await page.exposeFunction("staffClosed", closed.resolve)
    authorized = false;
    await page.clock.fastForward(61000);
    assert.equal(await closed.promise, 3);
  }
  isolated.assertIsolated();
});

test("staff fallback board processes rounds, alerts once and confirms reasoned cancellation", { tag: "@workflow" }, async ({ isolated }) => {
  const page = await isolated.context.newPage();
  await page.addInitScript(simulateAudio => {
    window.tones = 0;
    // Playwright WebKit on Windows lacks Web Audio. Count oscillator starts
    // at that boundary only, leaving native browser coverage intact.
    if (simulateAudio && typeof AudioContext === "undefined") {
      window.AudioContext = class {
        currentTime = 0;
        async resume() {}
        async close() {}
        createGain() {
          return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} };
        }
        createOscillator() {
          return { frequency: {}, connect() {}, start() { window.tones++; }, stop() {} };
        }
      };
      return;
    }
    const original = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) { window.tones++; original.apply(this, args); };
  }, test.info().project.name === "webkit");
  const mock = (path, body) => page.route(new URL(path, baseURL).href, route => route.fulfill({ json: body() }));
  await mock("/api/me", () => ({ user: { name: "Staff" } }));
  await mock("/api/admin/catalog", () => ({ revision: 0 }));
  let status = "pending", revision = 1, orderId = firstOrderId;
  const time = () => orderId === firstOrderId ? "1800000000000" : "1800000010000";
  await mock("/api/admin/dine-in/orders/summary", () => ({
    pendingCount: 1, preparingCount: 0, todayDoneOrderCount: 0, todayInKitchenTotalMillimes: 0, todayTotalMillimes: 0,
    latestPendingOrder: { orderId, createdAt: time() }, billRequests: ["7"],
  }));
  await page.route("**/api/admin/dine-in/orders?*", route => route.fulfill({ json: {
    orders: [{ orderId, status, session: true, locked: false, revision, createdAt: time(), customerName: null, customerNotes: null,
      tableLabel: "7", totalMillimes: 2000, items: [{productName:"Mint tea", quantity:2, lineTotalMillimes:2000, options:[]}] }],
    pagination: { limit: 25, nextCursor: null },
  } }));
  const actions = [];
  await page.route("**/api/admin/operations", route => {
    const body = route.request().postDataJSON();
    assert.match(route.request().headers()["idempotency-key"], /^[\w-]{43}$/);
    assert.equal(body.expectedRevision, String(revision));
    assert.equal(body.ticket, orderId);
    actions.push(body);
    status = body.status;
    return route.fulfill({ json: {revision: String(++revision)} });
  });
  await page.goto("/staff/orders");
  const button = name => page.getByRole("button", {name, exact:true});
  await expect(page.getByText(/Bill requested/)).toBeVisible();
  await expect(page.getByText(/Mint tea/)).toBeVisible();
  await button("Sound off").click();
  assert.equal(await page.evaluate(() => window.tones), 0);
  for (const label of ["Confirm order", "Start preparing", "Mark as done"]) await button(label).click();
  await expect(button("Mark as done")).toHaveCount(0);
  orderId = secondOrderId;
  revision = 1;
  status = "pending";
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(button("Confirm order")).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.tones)).toBe(1);
  await button("Cancel order").click();
  await expect(button("Yes, cancel order")).toBeDisabled();
  await page.getByLabel("Reason for cancellation").fill("Sold out");
  await button("Yes, cancel order").click();
  await expect(button("Cancel order")).toHaveCount(0);
  assert.deepEqual(actions.map(a => a.status), ["confirmed","preparing","completed","cancelled"]);
  assert.equal(actions.at(-1).reason,"Sold out");
  assert.equal(await page.evaluate(() => window.tones),1);
  isolated.assertIsolated();
});

test("staff quick availability sends only one dish and the saved revision", async ({ isolated }) => {
  const {page} = await photoEditor(isolated);
  let revision = 1;
  await page.route("**/api/admin/catalog/review", route => {
    assert.equal(route.request().method(), "GET");
    return route.fulfill({json:{revision,reviewedRevision:revision,reviewedAt:1700000000000}});
  });
  await page.route("**/api/admin/operations", route => {
    assert.deepEqual(route.request().postDataJSON(),{product:"test-product",available:false,expectedRevision:"1"});
    revision++;
    return route.fulfill({json:{revision:String(revision)}});
  });
  await page.goto("/staff/menu");
  const toggle = page.locator("button[aria-pressed]").filter({hasText:/Available|Sold out/i});
  await expect(toggle).toHaveAttribute("aria-pressed","true");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed","false");
  await expect(page.locator('[data-reviewed="2"]').filter({ hasText: "Saved menu prices checked." })).toBeVisible();
  await expect(page.getByText(/Review TND prices again/)).toHaveCount(0);
  await page.route("**/api/admin/catalog/review", route => route.fulfill({json:{revision:2,reviewedRevision:null,reviewedAt:null}}));
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.locator('[data-unreviewed="2"]').filter({ hasText: "Check the saved menu prices." })).toBeVisible();
  await page.route("**/api/admin/catalog/review", route => route.fulfill({json:{revision:2,reviewedRevision:2,reviewedAt:1700000000000}}));
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.locator('main [role=status][aria-live=polite] summary[data-reviewed="2"]')).toContainText("Saved menu prices checked.");
  isolated.assertIsolated();
});

test("availability rejection keeps the customer's round and shows actionable feedback", async ({ isolated }) => {
  const page = await isolated.context.newPage();
  let posts = 0;
  await page.route("**/api/dine-in/context", route => route.fulfill({
    json: { state: "owner", orderingEnabled: true, claim: "b".repeat(64) },
  }));
  await page.route("**/api/dine-in/orders", route => {
    posts++;
    return route.fulfill({status:400,json:{code:"invalid_selection"}});
  });
  await page.goto("/t/" + tokenA);
  await page.getByRole("button",{name:"Add Synthetic sandwich",exact:true}).click();
  const open = page.getByRole("button",{name:/View order/i}).last();
  await open.click();
  const submit = page.getByRole("button", {name:"Place dine-in order"});
  await submit.click();
  await expect(page.getByText(/A dish or option may no longer be available/)).toBeVisible();
  await expect(page.getByRole("dialog")).toContainText("Synthetic sandwich");
  assert.equal(await readPrimary(page,tokenA),null);
  await page.reload();
  await open.click();
  await expect(page.getByRole("dialog")).toContainText("Synthetic sandwich");
  await expect(submit).toBeEnabled();
  assert.equal(await readPrimary(page,tokenA),null);
  assert.equal(posts,1);
  isolated.assertIsolated();
});

test("staff messages reconcile stale initial, manual and background reads without polling", async ({isolated}) => {
  const page = await isolated.context.newPage();
  await page.addInitScript(() => {
    window.tones = 0;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) { window.tones++; start.apply(this, args); };
  });
  await page.clock.install();
  let reads = 0, active = 0, peak = 0, bill = false, name = "Old ticket", status = "pending";
  let orderId = firstOrderId;
  let hold = Promise.withResolvers();
  const created = () => orderId === firstOrderId ? "1800000000000" : "1800000010000";
  await page.route("**/api/me", route => route.fulfill({json:{user:{name:"Staff"}}}));
  await page.route("**/api/admin/catalog", route => route.fulfill({json:{revision:0}}));
  await page.route("**/api/realtime/auth", route => route.fulfill({json:{token:"fixture",channel:"staff"}}));
  await page.route("**/api/admin/dine-in/orders/summary", route => route.fulfill({json:{
    pendingCount:1, preparingCount:0, todayDoneOrderCount:0, todayTotalMillimes:0, todayInKitchenTotalMillimes:0,
    latestPendingOrder:{orderId,createdAt:created()}, billRequests:bill ? ["7"] : [],
  }}));
  await page.route("**/api/admin/dine-in/orders?*", async route => {
    const ticket = {orderId,status,session:true,locked:false,revision:1,createdAt:created(),
      customerName:null,customerNotes:null,tableLabel:"7",totalMillimes:2000,
      items:[{productName:name,quantity:1,lineTotalMillimes:2000,options:[]}]};
    reads++;
    peak = Math.max(peak, ++active);
    await hold.promise;
    active--;
    await route.fulfill({json:{orders:[ticket],pagination:{limit:25,nextCursor:null}}});
  });
  const emit = (...versions) => page.evaluate(values => {
    for (const version of values) window.emitStaff({type:"operations.changed",aggregateId:"a".repeat(36),
      id:"event-"+version,version:String(version)});
  },versions);
  const button = name => page.getByRole("button",{name,exact:true});
  await page.goto("/live/orders");
  await expect(page.getByText("Session connected")).toBeVisible();
  await expect.poll(() => active).toBe(1);
  name = "Initial change";
  await emit(1);
  hold.resolve();
  await expect(page.getByText(name)).toBeVisible();
  await button("Sound off").click();
  hold = Promise.withResolvers();
  await expect(button("Refresh")).toHaveCount(1);
  await button("Refresh").click();
  await expect.poll(() => active).toBe(1);
  orderId = secondOrderId;
  name = "Incoming tea";
  const pending = reads;
  const auth = page.waitForResponse("**/api/me");
  await emit(2,3,4,4,3);
  await auth;
  hold.resolve();
  await expect(page.getByText(name)).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.tones)).toBe(1);
  assert.ok(reads <= pending+2);
  hold = Promise.withResolvers();
  await emit(5);
  await expect.poll(() => active).toBe(1);
  await expect(button("Refresh")).toBeDisabled();
  status = "confirmed";
  await emit(6,7,8);
  hold.resolve();
  await expect(button("Start preparing")).toBeVisible();
  await expect(button("Refresh")).toBeEnabled();
  // A different pending round disappears from the active filter on customer cancellation.
  orderId = firstOrderId;
  name = "Customer round";
  status = "pending";
  await emit(9);
  await expect(page.getByText(name)).toBeVisible();
  status = "cancelled";
  bill = true;
  await emit(10);
  await expect(page.getByText(/Bill requested/)).toBeVisible();
  await expect(page.getByText(name)).toHaveCount(0);
  const settled = reads;
  await emit(10,9,2);
  await page.clock.runFor(100);
  assert.equal(reads,settled);
  await page.evaluate(() => window.setConnection("disconnected"));
  await expect(page.getByText("Session polling")).toBeVisible();
  await page.evaluate(() => window.setConnection("connected"));
  await expect(page.getByText("Session connected")).toBeVisible();
  bill = false;
  await emit(11);
  await expect(page.getByText(/Bill requested/)).toHaveCount(0);
  assert.equal(peak,1);
  assert.equal(await page.evaluate(() => window.tones),1);
  await page.getByText("Leave board").click();
  await expect(page.getByText("Outside board")).toBeVisible();
  const left = reads;
  await emit(12);
  await page.clock.runFor(100);
  assert.equal(reads,left);
  isolated.assertIsolated();
});

for (const mode of ["discard","edit","failure","conflict"]) test("quick availability with open editor: "+mode, async ({isolated}) => {
  const {page,requests,save} = await photoEditor(isolated);
  const pending = Promise.withResolvers();
  await page.route("**/api/admin/operations", async route => {
    await pending.promise;
    await route.fulfill({status:mode==="failure"?503:mode==="conflict"?409:200,json:{revision:"2"}});
  });
  await page.goto("/staff/menu");
  const toggle = page.locator("button[aria-pressed]").filter({hasText:/Available|Sold out/i});
  const edit = page.getByRole("button",{name:"Edit",exact:true});
  await toggle.click();
  await edit.click();
  const available = page.getByLabel("Available to order",{exact:true});
  const title = page.getByLabel(/Dish name/i);
  await title.fill("Edited sandwich");
  if (mode==="edit") {
    await available.uncheck();
    await available.check();
  }
  pending.resolve();
  if (mode==="failure" || mode==="conflict") {
    await expect(page.getByText(/Your menu could not be saved/)).toBeVisible();
    await expect(available).toBeChecked();
    await expect(title).toHaveValue("Edited sandwich");
  } else {
    await expect(page.getByRole("button",{name:"Save changes",exact:true})).toBeEnabled();
    await expect(title).toHaveValue("Edited sandwich");
    if (mode==="discard") {
      await page.getByRole("button",{name:"Discard dish edits"}).click();
      await expect(toggle).toHaveAttribute("aria-pressed","false");
      await edit.click();
      await title.fill("Later edit");
    } else await expect(available).toBeChecked();
    await save();
    await expect.poll(() => requests.length).toBe(1);
    assert.equal(requests[0][1].items[0].available,mode==="edit");
    assert.equal(requests[0][1].revision,2);
  }
  isolated.assertIsolated();
});

test("background review recovery clears only read errors", async ({isolated}) => {
  const {page} = await photoEditor(isolated);
  let failed = true, reviewed = false;
  await page.route("**/api/admin/catalog/review", route => route.fulfill({
    status:failed || route.request().method()==="POST" ? 503 : 200,
    json:{revision:1,reviewedRevision:reviewed?1:null,reviewedAt:reviewed?1700000000000:null},
  }));
  await page.goto("/staff/menu");
  const loadError = page.getByText(/price-review status could not be loaded/);
  await expect(loadError).toBeVisible();
  failed = false;
  const sync = () => page.evaluate(() => window.dispatchEvent(new Event("online")));
  await sync();
  await expect(page.locator('[data-unreviewed="1"]').filter({ hasText: "Check the saved menu prices." })).toBeVisible();
  await expect(loadError).toHaveCount(0);
  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button",{name:"I checked every TND price"}).click();
  const mutation = page.getByText(/could not be reviewed/);
  await expect(mutation).toBeVisible();
  reviewed = true;
  await sync();
  await expect(page.locator('[data-reviewed="1"]').filter({ hasText: "Saved menu prices checked." })).toBeVisible();
  await expect(mutation).toBeVisible();
  isolated.assertIsolated();
});

test("Tables blocks unfinished work and confirms only a freshly reviewed bill, with frozen retry", async ({ isolated }) => {
  const page = await isolated.context.newPage();
  const tableId = firstOrderId, visitId = secondOrderId;
  const mock = (path, json) => page.route("**"+path, route => route.fulfill({json}));
  await mock("/api/me", {user:{name:"Staff"}});
  await mock("/api/admin/catalog", {revision:0});
  await mockTables(page,[tableId]);
  let revision = 1, closed = false;
  const submitted = [];
  await page.route("**/api/admin/settlement?*", route => route.fulfill({headers:recoveryHeaders(1),json:closed ? null : {
    tableId, visitId, generation:"2", label:"5", expectedRevision:String(revision), billRevision:String(revision), membership:false, requested:true,
    outstanding:10000, accepted:10000, pending:0, count:1, page:0, eligible:revision>1, unfinished:Number(revision===1),
    rounds:[{number:1,status:revision===1?"preparing":"completed",items:[
      {name:"Tea",quantity:2,unit:5000,total:10000,options:[{name:"Mint",price:200}]}]}],
  }}));
  await page.route("**/api/admin/settlement", route => {
    submitted.push({key:route.request().headers()["idempotency-key"], body:route.request().postDataJSON()});
    if (submitted.length===1) {
      revision++;
      return route.fulfill({status:409,json:{error:"bill_changed"}});
    }
    closed = true;
    if (submitted.length===2) return route.abort("failed");
    return route.fulfill({json:{resourceId:visitId,status:200,revision:"4"}});
  });
  const button = name => page.getByRole("button",{name,exact:true});
  await page.goto("/staff/tables");
  await page.locator("[data-service-table]").click();
  await expect(page.getByText(/Unfinished orders/)).toBeVisible();
  await expect(button("Cash")).toHaveCount(0);
  revision++;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByText(/The bill changed/)).toBeVisible();
  await button("Review bill").last().click();
  await expect(page.getByText("Tea")).toBeVisible();
  await expect(page.getByText(/Mint \+/)).toBeVisible();
  await page.locator("summary").filter({hasText:"Close unpaid"}).click();
  await expect(button("Close unpaid")).toBeDisabled();
  const departureInput = page.getByLabel("Reason for unpaid departure");
  await expect(departureInput).toBeVisible();
  await expect(departureInput).toHaveCSS("border-top-style", "solid");
  await expect(departureInput).toHaveCSS("border-top-width", "1px");
  await departureInput.focus();
  await expect(departureInput).toBeFocused();
  await button("Cash").click();
  await expect(button("Cancel")).toBeFocused();
  await page.keyboard.press("Enter");
  assert.equal(submitted.length,0);
  await button("Cash").click();
  await confirmAction(page);
  await expect(page.getByText(/The bill changed/)).toBeVisible();
  assert.equal(submitted.length,1);
  await button("Review bill").last().click();
  await button("Card").click();
  await confirmAction(page);
  await button("Retry confirmation").click();
  await expect(page.getByText("Session closed")).toBeVisible();
  assert.deepEqual(submitted[1],submitted[2]);
  assert.notEqual(submitted[0].key,submitted[1].key);
  assert.deepEqual(submitted[1].body,{tableId,visitId,generation:"2",expectedRevision:"3",billRevision:"3",amount:10000,confirmed:true,outcome:"paid",method:"card"});
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await button("Review bill").click();
  await expect(page.getByText("Table available")).toBeVisible();
  isolated.assertIsolated();
});

test("paid owner starts fresh without submitting a previous round or reopening its bill", { tag: "@workflow" }, async ({ isolated }) => {
  const token = "D".repeat(43);
  let paid = false, restarted = false;
  await isolated.context.route("**/api/dine-in/context", route => {
    if (route.request().postDataJSON().restart) restarted = true;
    const owned = isolated.requests.length > 0;
    return route.fulfill({json:restarted ? {state:"available",orderingEnabled:true,restarted:true,submitted:true,claim:"c".repeat(64)}
      : paid ? {state:"available",paid:true,restart:"e".repeat(64),session:null}
      : {state:owned?"owner":"available",orderingEnabled:true,claim:(owned?"b":"a").repeat(64)}});
  });
  const page = await newPage(isolated,token);
  await openCheckout(page,{addItem:true});
  await submitOrder(page);
  paid = true;
  await page.reload();
  await openCheckout(page);
  await expect(page.getByRole("status").filter({hasText:"Payment received. Thank you!"})).toBeVisible();
  await workflowShot(page, "paid");
  await page.getByRole("button",{name:"Order again",exact:true}).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  assert.equal(restarted,true);
  assert.equal(isolated.requests.length,1);
  await openCheckout(page);
  await expect(page.getByRole("heading",{name:"Your table is waiting."})).toBeVisible();
  await page.keyboard.press("Escape");
  await openCheckout(page,{addItem:true});
  await submitOrder(page);
  assert.equal(JSON.parse(isolated.requests[1].body).claim,"c".repeat(64));
  assert.deepEqual(JSON.parse(isolated.requests[1].body).items,JSON.parse(isolated.requests[0].body).items);
  assert.notEqual(isolated.requests[0].key,isolated.requests[1].key);
  isolated.assertIsolated();
});

async function paidTabs(isolated, acknowledge = false) {
  const token = "D".repeat(43);
  let state = "available";
  const restart = "e".repeat(64);
  await isolated.context.route("**/api/dine-in/context", route => {
    const request = route.request().postDataJSON();
    const restarted = state === "paid" && request.restart === restart;
    if (restarted) state = "available";
    const submitted = restarted && (request.completed === firstOrderId ||
      route.request().headers()["idempotency-key"] === isolated.requests[0]?.key);
    const claim = state === "other" ? undefined : (isolated.requests.length ? "c" : "a").repeat(64);
    return route.fulfill({json:state === "paid" ? {state:"available",paid:true,restart,session:null}
      : {state, restarted, submitted, orderingEnabled:true, claim}});
  });
  const a = await newPage(isolated,token);
  await openCheckout(a,{addItem:true});
  await submitOrder(a);
  if (acknowledge) {
    await a.getByRole("button",{name:"I saved the tracking link"}).click();
    await expect.poll(async () => (await readPrimary(a,token))?.state).toBe("completed");
  }
  state = "paid";
  await a.reload();
  const b = await newPage(isolated,token);
  const again = page => page.getByRole("button",{name:"Order again",exact:true});
  for (const tab of [a,b]) {
    await openCheckout(tab);
    await expect(again(tab)).toBeVisible();
  }
  const key = "tabletap:dine-in-cart:visit:"+await scopedId(a,token);
  const draft = () => a.evaluate(key => JSON.parse(localStorage.getItem(key)),key);
  return {a,b,again,draft,token,occupy(value){state=value;}};
}

test("a stale paid tab cannot erase a two-product draft after Order Again", async ({isolated}) => {
  const {a,b,again,draft} = await paidTabs(isolated);
  await again(a).click();
  await a.getByRole("button",{name:"Add two products"}).click();
  await expect.poll(async () => (await draft()).items.length).toBe(2);
  const saved = await draft();
  assert.equal(saved.items.length,2);
  await again(b).click();
  await expect(b.getByRole("dialog")).toHaveCount(0);
  assert.deepEqual(await draft(),saved);
  assert.equal(isolated.requests.length,1);
  await openCheckout(b);
  await expect(b.getByRole("heading",{name:"Juice"})).toBeVisible();
  isolated.assertIsolated();
});

test("simultaneous Order Again clicks share one fresh context without resubmitting", async ({isolated}) => {
  const {a,b,again,draft,token} = await paidTabs(isolated,true);
  const release = await waitUntilLockHeld(a,token);
  await Promise.all([again(a).click(),again(b).click()]);
  await release();
  for (const page of [a,b]) {
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await openCheckout(page);
    await expect(page.getByRole("heading",{name:"Your table is waiting."})).toBeVisible();
  }
  assert.deepEqual((await draft()).items,[]);
  assert.equal(await readPrimary(a,token),null);
  assert.equal(isolated.requests.length,1);
  isolated.assertIsolated();
});

for (const outcome of ["pending","committed","acknowledged"]) {
  test(`stale Order Again preserves a replacement ${outcome} operation`, async ({isolated}) => {
    const {a,b,again,draft,token,occupy} = await paidTabs(isolated);
    await again(a).click();
    await openCheckout(a,{addItem:true});
    if (outcome==="pending") {
      isolated.setResponder(() => ({status:503,body:{}}));
      await a.getByRole("button",{name:"Place dine-in order"}).click();
      await expect(a.getByRole("button",{name:/Retry/})).toBeEnabled();
    } else {
      occupy("owner");
      await submitOrder(a);
      if (outcome==="acknowledged") {
        await a.getByRole("button",{name:"I saved the tracking link"}).click();
        await expect.poll(async () => (await readPrimary(a,token))?.state).toBe("completed");
      }
    }
    const saved = await readPrimary(a,token);
    const cart = await draft();
    assert.ok(saved);
    await again(b).click();
    await expect(b.getByRole("dialog")).toHaveCount(0);
    assert.deepEqual(await readPrimary(a,token),saved);
    assert.deepEqual(await draft(),cart);
    assert.equal(isolated.requests.length,2);
    isolated.assertIsolated();
  });
}

test("an occupied replacement table stays read-only on Order Again", async ({isolated}) => {
  const {a,b,again,occupy,token} = await paidTabs(isolated);
  const saved = await readPrimary(a,token);
  occupy("other");
  await again(b).click();
  await expect(b.getByRole("dialog")).toHaveCount(0);
  await openCheckout(b);
  await expect(b.getByText(/Another device is managing/)).toBeVisible();
  await expect(b.getByRole("button",{name:"Check ordering access"})).toBeEnabled();
  await expect(b.getByRole("button",{name:/Retry|Place dine-in order/})).toHaveCount(0);
  assert.deepEqual(await readPrimary(a,token),saved);
  assert.equal(isolated.requests.length,1);
  isolated.assertIsolated();
});

for (const interrupt of ["reload","network","429"]) {
  test(`Order Again preserves storage through ${interrupt} during restart`, async ({isolated}) => {
    const {a,b,again,token,draft,occupy} = await paidTabs(isolated);
    await a.keyboard.press("Escape");
    await a.getByRole("button",{name:"Add two products"}).click();
    await expect.poll(async () => (await draft()).items.length).toBe(2);
    const saved = await readPrimary(a,token);
    const cart = await draft();
    const entered = Promise.withResolvers(), release = Promise.withResolvers();
    await b.route("**/api/dine-in/context", async route => {
      if (!route.request().postDataJSON().restart) return route.fallback();
      entered.resolve();
      await release.promise;
      if (interrupt==="429") return route.fulfill({status:429,headers:{"Retry-After":"60"},json:{}});
      if (interrupt==="network") return route.abort("failed");
      await route.fulfill({json:{state:"available",orderingEnabled:true,claim:"c".repeat(64),restarted:true,submitted:true}});
    });
    await again(b).click();
    await entered.promise;
    if (interrupt==="reload") {
      occupy("other");
      await b.reload();
    }
    release.resolve();
    if (interrupt==="reload") {
      await openCheckout(b);
      await expect(b.getByText(/Another device is managing/)).toBeVisible();
    } else {
      await expect(b.getByRole("alert")).toContainText(/temporarily unavailable/);
      await expect(again(b)).toBeEnabled();
    }
    assert.deepEqual(await draft(),cart);
    assert.deepEqual(await readPrimary(a,token),saved);
    assert.equal(isolated.requests.length,1);
    isolated.assertIsolated();
  });
}

async function memberPanel(isolated) {
  const page = await isolated.context.newPage();
  const button = (name) => page.getByRole("button", { name, exact: true });
  const panel = page.locator("[data-visit-member]");
  const toggle = () => page.locator("[data-service-table]").first().click();
  const bill = {
    tableId: firstOrderId,
    visitId: secondOrderId,
    generation: "2",
    expectedRevision: "3",
    billRevision: "4",
    label: "5",
    membership: null,
    pending: 0,
    outstanding: 10000,
    accepted: 10000,
    eligible: true,
    rounds: [],
    page: 0,
    count: 1,
  };
  await page.route("**/api/me", (route) => route.fulfill({ json: { user: { name: "Staff" } } }));
  await page.route("**/api/admin/catalog", (route) => route.fulfill({ json: { revision: 0 } }));
  await mockTables(page, [firstOrderId]);
  await page.route("**/api/admin/settlement?*", (route) =>
    route.fulfill({ headers: recoveryHeaders(1), json: bill }),
  );
  await page.goto("/staff/tables");
  await toggle();
  await button("Add a member").click();
  await panel.locator("input").fill("ABCDEFGH");
  return { page, button, panel, bill, toggle };
}

for (const scenario of [
  "success",
  "conflict",
  "network",
  "dialog",
  "after-cancel",
  "failed-reset",
  "confirmed",
  "newer",
  "close",
]) {
  test("M03 recovery interrupted lookup " + scenario, async ({ isolated }) => {
    const { page, button, panel, bill, toggle } = await memberPanel(isolated);
    const find = button("Find member");
    const reset = "Reset ordering device";
    const endpoint = "**/api/admin/settlement/member";
    const lookups = [];
    await page.route(endpoint, (route) => {
      lookups.push(route);
    });
    const start = async () => {
      const count = lookups.length;
      await find.click();
      await expect.poll(() => lookups.length).toBe(count + 1);
    };
    const complete = async (route, outcome) => {
      if (outcome === "network") await route.abort();
      else if (outcome === "conflict") await route.fulfill({ status: 409, json: {} });
      else await route.fulfill({ json: { initials: outcome, suffix: "789", match: "opaque" } });
      await page.evaluate(
        () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
      );
    };
    await start();
    if (scenario === "newer") {
      await panel.locator("input").fill("ABCDEFGJ");
      await start();
      await complete(lookups[0], "conflict");
      await expect(find).toBeDisabled();
      await complete(lookups[1], "New");
      await expect(panel).toContainText("New");
      return;
    }
    if (scenario === "close") {
      await page.keyboard.press("Escape");
      await expect(panel).toHaveCount(0);
      await complete(lookups[0], "conflict");
      await toggle();
      await expect(button("Add a member")).toBeVisible();
      return;
    }
    const read = Promise.withResolvers();
    await page.route("**/api/admin/ownership/reset?*", (route) => {
      read.resolve(route);
    });
    await page.route("**/api/admin/ownership/reset", (route) => route.fulfill({ json: {} }));
    await page.locator("summary").filter({ hasText: reset }).click();
    await button(reset).click();
    const pending = await read.promise;
    const dialog = page.locator('[data-slot="dialog-content"]');
    if (scenario === "success" && process.env.CLICKMENU_M03)
      await page.screenshot({ path: capturePath("lookup-interrupted"), mask: [panel.locator("input")] });
    if (scenario !== "dialog" && scenario !== "after-cancel") await complete(lookups[0], scenario);
    await pending.fulfill({ status: scenario === "failed-reset" ? 503 : 200, json: bill });
    if (scenario === "failed-reset") {
      await expect(page.getByText(/Unable to verify/)).toBeVisible();
    } else {
      await expect(page.getByRole("heading", { name: /Reset ordering device/ })).toBeVisible();
      if (scenario === "dialog") await complete(lookups[0], "conflict");
      if (scenario === "confirmed") {
        await confirmAction(page);
        await expect(page.getByText(/Ordering device reset/)).toBeVisible();
        return;
      }
      await dialog.getByRole("button", { name: "Cancel", exact: true }).click({ timeout: 3000 });
    }
    await expect(find).toBeEnabled({ timeout: 2000 });
    await expect(panel.locator("input")).toHaveValue("ABCDEFGH");
    assert.equal(lookups.length, 1);
    if (scenario === "success" && process.env.CLICKMENU_M03)
      await page.screenshot({ path: capturePath("lookup-retry"), mask: [panel.locator("input")] });
    await start();
    if (scenario === "after-cancel") {
      await complete(lookups[0], "conflict");
      await expect(find).toBeDisabled();
    }
    await complete(lookups[1], "Retry");
    await expect(panel).toContainText("Retry");
  });
}

for (const outcome of ["ok", "failure", "denied", "dismiss", "dismiss-link"]) {
  test("@workflow post-link review " + outcome, async ({ isolated }) => {
    const { page, button, bill, toggle } = await memberPanel(isolated);
    let links = 0, resets = 0, reviews = 0;
    const member = { initials: "A…", suffix: "123", match: "opaque" };
    let held;
    await page.route("**/api/admin/ownership/reset?*", route => {
      resets++;
      return route.fulfill({ status: 404, json: {} });
    });
    await page.route("**/api/admin/settlement/member", route => {
      if (!route.request().postDataJSON().confirmed) return route.fulfill({ json: member });
      links++;
      Object.assign(bill, { membership: member, expectedRevision: "4", billRevision: "5" });
      if (outcome === "dismiss-link") { held = route; return; }
      return route.fulfill({ json: { resourceId: bill.visitId, revision: "4" } });
    });
    const fresh = { headers: recoveryHeaders(1), json: bill };
    await page.route("**/api/admin/settlement?*", route => {
      if (++reviews === 1 && outcome !== "dismiss-link") { held = route; return; }
      return route.fulfill(fresh);
    });
    await button("Find member").click();
    await page.locator("summary").filter({ hasText: "Reset ordering device" }).click();
    await button("Link member").evaluate(el => { el.click(); el.click(); });
    await expect.poll(() => Boolean(held)).toBe(true);
    await expect(button("Reset ordering device")).toBeDisabled({ timeout: 1500 });
    await button("Reset ordering device").evaluate(el => el.click());
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    if (outcome.startsWith("dismiss")) {
      await page.keyboard.press("Escape");
      await expect(page.locator('[data-slot="sheet-content"]')).toHaveCount(0);
      await toggle();
      await expect(button("Cash")).toBeEnabled();
    }
    await held.fulfill(outcome === "dismiss-link" ? { json: { resourceId: bill.visitId, revision: "4" } }
      : outcome === "failure" || outcome === "denied" ? { status: outcome === "failure" ? 503 : 401, json: {} } : fresh);
    if (outcome === "failure") await button("Review bill").click();
    if (outcome === "denied") {
      await expect(button("Reload")).toBeVisible();
      await expect(button("Cash")).toHaveCount(0);
    } else {
      await expect(button("Cash")).toBeEnabled();
      await expect(page.locator("[data-visit-member]")).toContainText("123");
    }
    assert.equal(links, 1);
    assert.equal(resets, 0);
    isolated.assertIsolated();
  });
}

for (const status of [401, 403, 400, 404, 503, "offline", "timeout", "same-name"]) {
  test("@workflow settlement access " + status, async ({ isolated }) => {
    const { page, button, panel, toggle } = await memberPanel(isolated);
    if (status === "same-name") {
      const other = await isolated.context.newPage();
      await other.route("**/staff/tables", r => r.fulfill({ contentType: "text/html", body: "<main></main>" }));
      await other.goto("/staff/tables");
      await other.evaluate(() => {
        const channel = new BroadcastChannel("clickmenu:admin-session-change");
        channel.postMessage(null);
        channel.postMessage(null);
        channel.close();
      });
      await other.close();
    } else {
      if (status === "timeout") await page.evaluate(() => {
        const send = window.fetch;
        window.fetch = (url, init) => url === "/api/admin/settlement/member"
          ? Promise.reject(new DOMException("Timeout", "TimeoutError")) : send(url, init);
      });
      else await page.route("**/api/admin/settlement/member", route =>
        status === "offline" ? route.abort() : route.fulfill({ status, json: {} }));
      await button("Find member").click();
    }
    if ([401, 403, "same-name"].includes(status)) {
      await expect(button("Cash")).toHaveCount(0, { timeout: 1800 });
      await expect(panel).toHaveCount(0);
      await expect(button("Reload")).toBeVisible();
      await page.keyboard.press("Escape");
      await toggle();
      const verified = page.waitForResponse("**/api/me");
      await button("Reload").click();
      await verified;
      await toggle();
      await expect(button("Cash")).toBeEnabled();
    } else {
      await expect(button("Find member")).toBeEnabled();
      await expect(button("Cash")).toBeEnabled();
    }
    isolated.assertIsolated();
  });
}

for (const scenario of ["linked", "guest", "other", "missing", "unavailable"]) {
  test("M03 recovery disabled reconciliation " + scenario, async ({ isolated }) => {
    const { page, button, bill, panel, toggle } = await memberPanel(isolated);
    await page.route("**/api/admin/settlement/member", (route) => {
      if (!route.request().postDataJSON().confirmed)
        return route.fulfill({ json: { initials: "A…", suffix: "123", match: "opaque" } });
      bill.expectedRevision = "4";
      bill.billRevision = "5";
      bill.membership =
        scenario === "guest"
          ? false
          : scenario === "other"
            ? { initials: "B…", suffix: "456" }
            : { initials: "A…", suffix: "123" };
      if (scenario === "missing") delete bill.membership;
      return route.abort();
    });
    await button("Find member").click();
    await button("Link member").click();
    await expect(page.getByText(/Link not confirmed/)).toBeVisible();
    if (scenario === "unavailable")
      await page.route("**/api/admin/settlement?*", (route) => route.fulfill({ status: 503, json: {} }));
    if (scenario === "linked" || scenario === "missing") {
      await page.reload();
      await toggle();
    } else await button("Review bill").click();
    if (scenario === "missing" || scenario === "unavailable") {
      await expect(page.getByText(/Unable to verify/)).toBeVisible({ timeout: 2000 });
      await expect(button("Cash")).toHaveCount(0);
    } else {
      await expect(button("Cash")).toBeEnabled();
      if (scenario === "guest") await expect(panel).toHaveCount(0);
      else {
        await expect(panel).toContainText(scenario === "other" ? "456" : "123");
        if (scenario === "other") await expect(panel).not.toContainText("123");
      }
    }
    await expect(button("Add a member")).toHaveCount(0);
    await expect(button("Link member")).toHaveCount(0);
  });
}

for (const scenario of ["conflict", "unauthorized", "success", "paid-first", "lost", "dismiss"]) {
  test("M03 recovery payment owns lookup " + scenario, async ({ isolated }) => {
    const page = await isolated.context.newPage();
    const button = (name) => page.getByRole("button", { name, exact: true });
    const toggle = () => page.locator("[data-service-table]").first().click();
    const pending = () =>
      page.evaluate(
        () => Object.keys(sessionStorage).filter((k) => k.startsWith("clickmenu:settlement:")).length,
      );
    const visitId = secondOrderId;
    await page.route("**/api/me", (route) => route.fulfill({ json: { user: { name: "Staff" } } }));
    await page.route("**/api/admin/catalog", (route) => route.fulfill({ json: { revision: 0 } }));
    await mockTables(page, [firstOrderId]);
    const requests = [];
    await page.route("**/api/admin/settlement?*", (route) =>
      route.fulfill({
        headers: recoveryHeaders(1),
        json: requests.length
          ? null
          : {
              tableId: firstOrderId,
              visitId,
              generation: "2",
              expectedRevision: "3",
              billRevision: "4",
              label: "5",
              membership: null,
              pending: 0,
              outstanding: 10000,
              accepted: 10000,
              eligible: true,
              rounds: [],
              page: 0,
              count: 1,
            },
      }),
    );
    const lookup = Promise.withResolvers(),
      ack = Promise.withResolvers();
    const endpoint = "**/api/admin/settlement/member";
    await page.route(endpoint, async (route) => {
      await lookup.promise;
      await route.fulfill(
        scenario === "success"
          ? { json: { initials: "X…", suffix: "789", match: "opaque" } }
          : { status: scenario === "unauthorized" ? 401 : 409, json: {} },
      );
    });
    await page.route("**/api/admin/settlement", async (route) => {
      requests.push({ key: route.request().headers()["idempotency-key"], body: route.request().postData() });
      await ack.promise;
      if (scenario === "lost" && requests.length === 1) return route.abort();
      await route.fulfill({ json: { resourceId: visitId, revision: "4", status: 200 } });
    });
    await page.goto("/staff/tables");
    await toggle();
    await button("Add a member").click();
    await page.locator("[data-visit-member] input").fill("ABCDEFGH");
    await Promise.all([page.waitForRequest(endpoint), button("Find member").click()]);
    await button("Cash").click();
    await confirmAction(page);
    await expect.poll(() => requests.length).toBe(1);
    assert.equal(await pending(), 1);
    const closed = page.getByText("Session closed", { exact: true });
    if (scenario === "paid-first") {
      ack.resolve();
      await expect(closed).toBeVisible();
    }
    if (scenario === "dismiss") await page.keyboard.press("Escape");
    const arrived = page.waitForResponse(endpoint);
    lookup.resolve();
    await arrived;
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))),
    );
    await expect(page.getByText(/The bill changed|X…/)).toHaveCount(0);
    ack.resolve();
    if (scenario === "lost" || scenario === "dismiss") {
      if (scenario === "dismiss") await toggle();
      await expect(button("Retry confirmation")).toBeVisible();
      assert.equal(await pending(), 1);
      await button("Retry confirmation").click();
      await expect.poll(() => requests.length).toBe(2);
      assert.deepEqual(requests[0], requests[1]);
    } else assert.equal(requests.length, 1);
    await expect(closed).toBeVisible();
    assert.equal(await pending(), 0);
    isolated.assertIsolated();
  });
}

for (const outcome of ["paid","zero","unpaid"]) {
  test(`recover uncertain ${outcome} after collapse, table switch, reuse and reload`, async ({isolated}) => {
    const page = await isolated.context.newPage();
    const ids = [firstOrderId,secondOrderId];
    const visitId = "00000000-0000-4000-8000-000000000005";
    const calls = [];
    let session = 1;
    const mock = (path,json) => page.route("**"+path,route=>route.fulfill({json}));
    await mock("/api/me",{user:{name:"Staff"}});
    await mock("/api/admin/catalog",{revision:0});
    await mockTables(page,ids);
    await page.route("**/api/admin/settlement?*",route=>{
      if (!session) return route.fulfill({status:401,json:{error:"authentication_required"}});
      const tableId = new URL(route.request().url()).searchParams.get("tableId");
      const amount = outcome==="zero" ? 0 : 10000;
      const scope = tableId===firstOrderId ? session : 9;
      return route.fulfill({headers:recoveryHeaders(scope),json:tableId===secondOrderId ? null : {
        tableId, visitId:calls.length ? secondOrderId : visitId, generation:calls.length?"4":"2", label:"5",
        expectedRevision:"7",billRevision:"5",membership:false,pending:0,outstanding:amount,accepted:amount,eligible:true,rounds:[],page:0,count:1,
      }});
    });
    await page.route("**/api/admin/settlement",route=>{
      const request = route.request();
      calls.push({key:request.headers()["idempotency-key"],body:request.postData(),scope:request.headers()["x-settlement-scope"]});
      if (calls.length===1) return route.abort("failed");
      return route.fulfill({json:{resourceId:visitId,status:200,revision:"8"}});
    });
    const close = () => page.keyboard.press("Escape");
    const button = name=>page.getByRole("button",{name,exact:true});
    const toggle = i=>page.locator("[data-service-table]").nth(i).click();
    await page.goto("/staff/tables");
    await toggle(0);
    if (outcome==="unpaid") await page.locator("summary").filter({hasText:"Close unpaid"}).click();
    if (outcome==="unpaid") await page.getByLabel("Reason for unpaid departure").fill("private departure reason");
    await button({paid:"Cash",zero:"Close zero balance",unpaid:"Close unpaid"}[outcome]).click();
    await confirmAction(page);
    const retry = button("Retry confirmation");
    await expect(retry).toBeVisible();
    await close();
    await toggle(0);
    await expect(retry).toBeVisible({timeout:3000});
    await close();
    await toggle(1);
    await expect(page.getByText("Table available")).toBeVisible();
    await expect(retry).toHaveCount(0);
    await close();
    await toggle(0);
    await expect(retry).toBeVisible();
    const saved = await page.evaluate(()=>JSON.stringify(sessionStorage));
    for (const secret of [calls[0].key,visitId,"private departure reason",recoveryHeaders(1)["x-settlement-key"]])
      assert.equal(saved.includes(secret),false);
    session=2;
    await retry.click();
    await expect(page.getByText(/Unable to verify/)).toBeVisible();
    assert.equal(calls.length,1);
    for (const current of [0,2,1]) {
      session=current;
      await page.reload();
      await toggle(0);
      if (!session) await expect(page.getByText(/Unable to verify/)).toBeVisible();
      else if (session===2) await expect(button(outcome==="zero"?"Close zero balance":"Cash")).toBeVisible();
      else await expect(page.getByText(/Settlement unconfirmed/)).toBeVisible();
      await expect(retry).toHaveCount(session===1?1:0);
    }
    assert.equal(calls.length,1);
    await retry.click();
    await expect(page.getByText("Session closed")).toBeVisible();
    assert.deepEqual(calls[0],calls[1]);
    assert.equal(calls[0].scope,recoveryHeaders(1)["x-settlement-scope"]);
    assert.equal(JSON.parse(calls[1].body).visitId,visitId);
    if (outcome==="unpaid") assert.equal(JSON.parse(calls[1].body).reason,"private departure reason");
    await page.reload();
    await toggle(0);
    await expect(button(outcome==="zero"?"Close zero balance":"Cash")).toBeVisible();
    await expect(retry).toHaveCount(0);
    isolated.assertIsolated();
  });
}

function recoveryHeaders(scope) {
  return {"x-settlement-scope":Buffer.alloc(16,scope).toString("hex"),"x-settlement-key":Buffer.alloc(32,scope).toString("base64")};
}

async function expectPaymentGeometry(page, dialog) {
  const { width, height } = page.viewportSize()
  await expect.poll(async () => {
    const box = await dialog.boundingBox()
    if (!box) return Infinity
    if (width < 1024) return Math.abs(box.y + box.height - height)
    return Math.max(
      Math.abs(box.x + box.width / 2 - width / 2),
      Math.abs(box.y + box.height / 2 - height / 2),
    )
  }, { message: "Payment should sit at the mobile bottom or desktop viewport center" }).toBeLessThanOrEqual(1)
}

for (const [width,letter,close,again] of [[375,"D","Close","Order again"],[390,"E","Fermer","Commander à nouveau"],[375,"F","إغلاق","اطلب مجددًا"],[1280,"D","Close","Order again"],[1280,"F","إغلاق","اطلب مجددًا"]]) {
  test(`paid drawer dismisses without restart at ${width}px in ${letter}`, async ({isolated})=>{
    const token=letter.repeat(43);
    let restarts=0, paid=false;
    await isolated.context.route("**/api/dine-in/context",route=>{
      if (route.request().postDataJSON().restart) restarts++;
      return route.fulfill({json:paid?{state:"available",paid:true,restart:"e".repeat(64)}:{state:"available",orderingEnabled:true,claim:"a".repeat(64)}});
    });
    const page=await newPage(isolated,token);
    await page.setViewportSize({width,height:800});
    await page.getByRole("button",{name:"Add two products"}).click();
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem(
      Object.keys(localStorage).find(k => k.startsWith("tabletap:dine-in-cart:")),
    ))?.length)).toBe(2);
    paid=true;
    await page.reload();
    const storage=()=>page.evaluate(()=>JSON.stringify(localStorage));
    const before=await storage();
    for (const keyboard of [false,true]) {
      await openCheckout(page);
      const dialog=page.getByRole("dialog");
      const control=dialog.getByRole("button",{name:close,exact:true});
      await expect(dialog.getByRole("button",{name:again})).toBeVisible();
      await expect(control).toBeInViewport({timeout:3000});
      await expect(dialog).toHaveAttribute("dir", letter === "F" ? "rtl" : "ltr");
      if (width < 1024) {
        await expect.poll(async () => {
          const box = await dialog.boundingBox();
          return Math.round(letter === "F" ? box.x : width - box.x - box.width);
        }).toBe(0);
      }
      await expectPaymentGeometry(page, dialog);
      if (keyboard) await page.keyboard.press("Escape");
      else await control.click();
      await expect(dialog).toHaveCount(0);
      await expect(page.getByTestId("open-checkout")).toBeFocused();
      assert.equal(await storage(),before);
    }
    assert.equal(restarts,0);
    assert.equal(isolated.requests.length,0);
    isolated.assertIsolated();
  });
}

for (const [language, add, view] of [
  ["en", "Add Synthetic sandwich", "View order"],
  ["ar", "أضف ساندويتش تجريبي", "عرض الطلب"],
]) {
  test(`floating cart preserves its center throughout a press in ${language}`, async ({ isolated }) => {
    await isolated.context.addCookies([{ name: "clickmenu-language", value: language, url: baseURL }]);
    const page = await isolated.context.newPage();
    await page.goto(`/t/${tokenA}`);
    await page.getByRole("button", { name: add, exact: true }).click();
    const cart = page.getByRole("button", { name: new RegExp(view) }).last();
    for (const width of [320, 375, 390]) {
      await page.setViewportSize({ width, height: 820 });
      for (const reducedMotion of ["reduce", "no-preference"]) {
        await page.emulateMedia({ reducedMotion });
        await cart.hover();
        const before = await cart.boundingBox();
        await page.mouse.down();
        const held = await cart.boundingBox();
        // Release outside the button to measure it again without opening the drawer.
        await page.mouse.move(1, 1);
        await page.mouse.up();
        const after = await cart.boundingBox();
        for (const rect of [before, held, after]) {
          assert.ok(rect.x >= 0 && rect.x + rect.width <= width);
          assert.ok(Math.abs(rect.x + rect.width / 2 - width / 2) < 1);
        }
        assert.equal(held.y - before.y, reducedMotion === "reduce" ? 0 : 1);
        assert.equal(after.y, before.y);
      }
    }
    isolated.assertIsolated();
  });
}

for (const [language, dish] of [["ar", "شكشوكة"], ["en", "Shakshuka"], ["fr", "Chakchouka"]]) {
  test(`option prices align at the logical end in both menus in ${language}`, async ({ isolated }) => {
    await isolated.context.addCookies([{ name: "clickmenu-language", value: language, url: baseURL }]);
    const page = await isolated.context.newPage();
    await page.setViewportSize({ width: 375, height: 820 });
    for (const path of [`/t/${tokenA}`, "/menu"]) {
      await page.goto(path);
      await page.getByRole("button", { name: new RegExp(": " + dish + "$") }).click();
      const group = page.getByRole("dialog").getByRole("group");
      const options = group.getByRole("checkbox");
      if (path === "/menu") await expect(options).toHaveCount(0);
      else {
        await options.first().check();
        await expect(options.first()).toBeChecked();
      }
      const prices = group.locator(".money");
      await expect(prices).toHaveCount(3);
      for (const price of await prices.all()) {
        await expect(price).toHaveCSS("direction", "ltr");
        await expect(price).toHaveCSS("font-variant-numeric", "tabular-nums");
        // Read both edges in the same animation frame while the dialog opens.
        const gap = await price.evaluate((el, rtl) => {
          const bounds = el.closest("fieldset").getBoundingClientRect();
          const rect = el.getBoundingClientRect();
          return rtl ? rect.left - bounds.left : bounds.right - rect.right;
        }, language === "ar");
        assert.ok(Math.abs(gap) < 1, `unexpected price gap ${gap}`);
      }
      assert.ok(await group.evaluate(el => el.scrollWidth <= el.clientWidth));
    }
    isolated.assertIsolated();
  });
}

for (const retry of [false, true]) {
  test(`table creation waits for the delayed ${retry ? "retry" : "initial"} snapshot`, async ({ isolated }) => {
    const page = await isolated.context.newPage();
    await staffFixture(page);
    const existing = { id: firstOrderId, label: "Garden", qrStatus: "active", qrVersion: 1, isActive: true };
    const created = { ...existing, id: secondOrderId, label: "Patio" };
    let failRead = retry;
    let writes = 0;
    let reads = 0;
    const gate = Promise.withResolvers();
    await page.route("**/api/admin/tables", async route => {
      if (route.request().method() === "GET") {
        reads++;
        if (failRead) return route.fulfill({ status: 503, json: {} });
        const tables = writes === 2 ? [existing, created] : [existing];
        await gate.promise;
        return route.fulfill({ json: { tables } });
      }
      if (++writes === 1) return route.fulfill({ status: 409, json: {} });
      return route.fulfill({ json: { table: created, url: baseURL + "/t/" + tokenA } });
    });
    const read = page.waitForRequest("**/api/admin/tables");
    await page.goto("/staff/tables?manage=1");
    await read;
    if (retry) {
      const button = page.getByRole("button", { name: "Retry loading" });
      await expect(button).toBeVisible();
      failRead = false;
      await Promise.all([page.waitForRequest("**/api/admin/tables"), button.click()]);
    }
    const field = page.getByRole("textbox", { name: "Table label" });
    const submit = page.getByRole("button", { name: "Add table" });
    try {
      await field.fill(created.label);
      await expect(submit).toBeDisabled();
      await field.press("Enter");
      await field.evaluate(el => el.form.requestSubmit());
      await expect(field).toHaveValue(created.label);
      assert.equal(writes, 0);
    } finally {
      gate.resolve();
    }
    await expect(submit).toBeEnabled();
    await field.press("Enter");
    await expect(page.getByText("A table with this label already exists.")).toBeVisible();
    await expect(field).toHaveValue(created.label);
    await submit.click();
    await expect(page.locator("[data-table-qr-code] svg")).toBeVisible();
    await page.getByRole("tab", { name: "Saved tables" }).click();
    const rows = page.getByRole("article");
    await expect(rows).toHaveCount(2);
    const garden = rows.filter({ hasText: existing.label }).getByRole("textbox");
    await expect(garden).toHaveValue(existing.label);
    await garden.fill("Garden draft");
    const readsBeforeSwitch = reads;
    await page.locator("[data-admin-root] header select").selectOption("fr");
    await expect(page.locator("[data-admin-root] header select")).toHaveValue("fr");
    await expect(garden).toHaveValue("Garden draft");
    await expect(rows.filter({ hasText: created.label })).toHaveCount(1);
    assert.equal(reads, readsBeforeSwitch);
    await page.reload();
    await page.getByRole("tab").last().click();
    await expect(rows).toHaveCount(2);
    await expect(garden).toHaveValue(existing.label);
    await expect(rows.filter({ hasText: created.label })).toHaveCount(1);
    assert.equal(writes, 2);
    isolated.assertIsolated();
  });
}

test("table navigation ignores an abandoned read", async ({ isolated }) => {
  const page = await isolated.context.newPage();
  await staffFixture(page);
  const gate = Promise.withResolvers();
  await page.route("**/api/admin/tables", async route => {
    await gate.promise;
    await route.fulfill({ json: { tables: [] } });
  });
  await Promise.all([page.waitForRequest("**/api/admin/tables"), page.goto("/staff/tables?manage=1")]);
  await page.goto("/menu");
  gate.resolve();
  await expect(page.getByRole("heading", { name: "Synthetic sandwich" })).toBeVisible();
  isolated.assertIsolated();
});

async function staffFixture(page) {
  await page.route("**/api/me", route => route.fulfill({ json: { user: { name: "Staff" } } }));
  await page.route("**/api/admin/catalog", route => route.fulfill({ json: { revision: 0 } }));
}

test("generated and rotated QR values survive narrow layouts, copy, print and download", async ({ isolated }) => {
  const page = await isolated.context.newPage();
  await staffFixture(page);
  const url = baseURL + "/" + "restaurant".repeat(12) + "/t/" + tokenA;
  const rotated = url.replace(tokenA, tokenB);
  const table = { id: firstOrderId, label: "Terrace", qrStatus: "active", qrVersion: 1, isActive: true };
  await page.route("**/api/admin/tables", route => route.fulfill({
    json: route.request().method() === "GET" ? { tables: [] } : { table, url },
  }));
  await page.route("**/api/admin/tables/*/rotate", route => route.fulfill({ json: { qrVersion: 2, url: rotated } }));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/staff/tables?manage=1");
  await page.getByRole("textbox", { name: "Table label" }).fill(table.label);
  await page.getByRole("button", { name: "Add table" }).click();
  const code = page.locator("[data-table-qr-code] svg");
  await expect(code).toBeVisible();
  const originalGraphic = await code.innerHTML();
  await expect(page.getByText(url, { exact: true })).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(navigator.clipboard, "writeText", {
      configurable: true,
      value: async () => { throw new Error("Clipboard denied"); },
    });
  });
  const copy = page.getByRole("button", { name: "Copy link", exact: true });
  await expect(copy).toHaveCount(1);
  await copy.click();
  await expect(page.getByRole("status").filter({ hasText: "Select the link" })).toBeVisible();
  for (const width of [320, 375, 390, 430, 768, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 812 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    const rect = await code.boundingBox();
    assert.ok(rect.width > 120 && Math.abs(rect.width - rect.height) < 1);
  }
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download QR" }).click();
  assert.equal((await download).suggestedFilename(), "terrace-qr.svg");
  await page.emulateMedia({ media: "print" });
  await expect(code).toBeVisible();
  await page.emulateMedia({ media: "screen" });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.getByRole("tab", { name: "Saved tables" }).click();
  page.once("dialog", dialog => dialog.accept());
  const trigger = page.getByRole("button", { name: "Rotate QR code" });
  await trigger.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("textbox")).toHaveValue(rotated);
  const graphic = dialog.locator("[data-table-qr-code] svg");
  await expect(graphic).toBeVisible();
  assert.ok(await graphic.innerHTML() !== originalGraphic, "Rotation must change the QR graphic");
  await expect(dialog.getByText("Preparing the QR code…")).toHaveCount(0);
  const size = await graphic.boundingBox();
  assert.ok(size.width > 120 && Math.abs(size.width - size.height) < 1);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
  const rotatedDownload = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download QR" }).click();
  assert.equal((await rotatedDownload).suggestedFilename(), "terrace-qr.svg");
  await page.emulateMedia({ media: "print" });
  // Print CSS hides the dialog itself and exposes only the printable card.
  await expect(page.locator("[data-table-qr-card] [data-table-qr-code] svg")).toBeVisible();
  await page.emulateMedia({ media: "screen" });
  assert.equal(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth), true);
  await expect(dialog.getByText(/Select the link/)).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Copy link" })).toHaveCount(1);
  await page.evaluate(() => {
    Object.defineProperty(navigator.clipboard, "writeText", { configurable: true, value: () => new Promise((resolve) => { window.finishCopy = resolve; }) });
  });
  await dialog.getByRole("button", { name: "Copy link" }).click();
  await page.evaluate(() => {
    Object.defineProperty(navigator.clipboard, "writeText", { configurable: true, value: async () => { throw new Error("Clipboard denied"); } });
  });
  await dialog.getByRole("button", { name: "Copy link" }).click();
  await page.evaluate(() => window.finishCopy());
  await expect(dialog.getByRole("status").filter({ hasText: "Select the link" })).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(navigator.clipboard, "writeText", { value: async value => { window.copied = value; } });
  });
  await dialog.getByRole("button", { name: "Copy link" }).first().click();
  await expect(dialog.getByRole("status").filter({ hasText: "Link copied" })).toBeVisible();
  assert.equal(await page.evaluate(() => window.copied), rotated);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  const lastLink = page.getByRole("textbox", {name: /Last link shown here/});
  await expect(lastLink).toHaveValue(rotated);
  await page.evaluate(tableId => window.dispatchEvent(new StorageEvent("storage", {
    key:"thehood:table-qr-pending-rotation:v1", newValue:JSON.stringify({tableId}),
  })), table.id);
  await expect(lastLink).toHaveCount(0);
  isolated.assertIsolated();
});

test("French table failure offers retry without announcing an empty list", async ({ isolated }) => {
  const page = await isolated.context.newPage();
  await staffFixture(page);
  await isolated.context.addCookies([{ name: "clickmenu-admin-language", value: "fr", url: baseURL }]);
  let failed = true;
  await page.route("**/api/admin/tables", route => route.fulfill(failed
    ? { status: 503, json: { error: "Unavailable" } }
    : { json: { tables: [] } }));
  await page.setViewportSize({ width: 320, height: 710 });
  await page.goto("/staff/tables?manage=1");
  await page.getByRole("tab", { name: "Tables enregistrées" }).click();
  const alert = page.getByRole("main").getByRole("alert");
  await expect(alert).toContainText("Impossible de charger la liste des tables");
  const empty = page.getByText("Aucune table pour le moment.");
  await expect(empty).toHaveCount(0);
  failed = false;
  await page.getByRole("button", { name: "Réessayer" }).click();
  await expect(empty).toBeVisible();
  await expect(alert).toHaveCount(0);
  isolated.assertIsolated();
});

test("French price review keeps its instructions and action localized on mobile", async ({ isolated }) => {
  const page = await isolated.context.newPage();
  await isolated.context.addCookies([{ name: "clickmenu-admin-language", value: "fr", url: baseURL }]);
  await page.setViewportSize({ width: 320, height: 720 });
  await page.route("**/api/me", route => route.fulfill({ json: { user: { name: "Staff" } } }));
  await page.route("**/api/admin/catalog", route => route.fulfill({ json: {
    revision: 1, settings: { name: "Test", tagline: "", description: "", address: "", hours: "", publicUrl: "" },
    categories: [], items: [],
  } }));
  await page.route("**/api/admin/catalog/review", route => route.fulfill({
    json: { revision: 1, reviewedRevision: null, reviewedAt: null },
  }));
  await page.goto("/staff/menu");
  const review = page.getByRole("region", { name: "Vérification des prix en TND" });
  await expect(review).toContainText("chaque option");
  await expect(review.locator('[data-unreviewed="1"]')).toHaveText("Vérifiez les prix de la carte enregistrée.");
  await expect(review.getByRole("button", { name: "J’ai vérifié tous les prix en TND" })).toBeVisible();
  assert.equal(await review.evaluate(el => el.scrollWidth <= el.clientWidth), true);
  isolated.assertIsolated();
});

// Sample outside, fill and border in CSS paint order. The canvas composites
// translucent colors over the surfaces behind them before we compute luminance.
function unpaidContrast(input) {
  const ctx = document.createElement("canvas").getContext("2d")
  const paint = (color, x) => {
    ctx.fillStyle = color
    ctx.fillRect(x, 0, 3 - x, 1)
  }
  const layers = []
  for (let el = input.parentElement; el; el = el.parentElement) layers.unshift(el)
  paint("white", 0)
  for (const el of layers) paint(getComputedStyle(el).backgroundColor, 0)
  const style = getComputedStyle(input)
  if (style.backgroundClip !== "border-box") throw new Error("Check border paint order")
  paint(style.backgroundColor, 1)
  paint(style.borderTopColor, 2)
  const luminance = (x) => ctx.getImageData(x, 0, 1, 1).data.slice(0, 3).reduce((sum, v, i) => {
    const c = v / 255
    return sum + [0.2126, 0.7152, 0.0722][i] * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  }, 0.05)
  const border = luminance(2)
  return [luminance(0), luminance(1)].map((l) => Math.max(border, l) / Math.min(border, l))
}

for (const colorScheme of ["light", "dark"]) {
  test("Unpaid reason boundary contrast in " + colorScheme, async ({ isolated }) => {
    const { page } = await workspace(isolated)
    await page.emulateMedia({ colorScheme })
    await page.goto("/staff/tables")
    await expect(page.locator("html")).toHaveClass(new RegExp(colorScheme))
    await page.locator("[data-service-table]").first().click()
    await page.locator("summary").filter({ hasText: "Close unpaid" }).press("Enter")
    const input = page.getByLabel("Reason for unpaid departure")
    await expect(input).toBeVisible()
    await expect(input).toHaveCSS("border-style", "solid")
    const ratios = await input.evaluate(unpaidContrast)
    console.log("Unpaid boundary contrast", colorScheme, ratios)
    for (const ratio of ratios) assert.ok(ratio >= 3, "Unpaid boundary contrast " + ratio)
    // Negative control on this page only. Same color at negligible opacity.
    await input.evaluate((el) => {
      el.style.borderColor = "color-mix(in srgb, " + getComputedStyle(el).borderTopColor + " 5%, transparent)"
    })
    const faint = await input.evaluate(unpaidContrast)
    assert.ok(faint.every((ratio) => ratio < 3), "Faint border must fail on both surfaces")
    isolated.assertIsolated()
  })
}

for (const [language, card, label] of [
  ["en", "Card", "Outstanding"],
  ["fr", "Carte", "À payer"],
  ["ar", "بطاقة", "المبلغ المستحق"],
]) {
  test("cashier totals scale and reflow through confirmation @workflow " + language, async ({ isolated }) => {
    if (!process.env.CLICKMENU_WORKFLOWS) await publicAssets(isolated.context)
    const { page, tables, state } = await workspace(isolated, language)
    tables[0].accepted = 999999999
    await page.setViewportSize({ width: 320, height: 640 })
    await page.goto("/staff/tables")
    await page.locator("[data-service-table]").first().press("Enter")
    const sheet = page.locator('[data-slot="sheet-content"]')
    const line = sheet.locator("strong[aria-live]").filter({ hasText: label })
    const due = line.locator("bdi")
    const payment = sheet.getByRole("button", { name: card, exact: true })
    const dialog = page.locator('[data-slot="dialog-content"]')
    const amount = dialog.locator("div > bdi").first()
    const expected = formatTndPrice(tables[0].accepted, language)

    async function check(value, surface, rem) {
      await expect(value).toHaveText(expected)
      await expect(value).toHaveCSS("font-size", rem * 16 + "px")
      for (const [width, height] of [[320, 640], [390, 480], [320, 180]]) {
        await page.setViewportSize({ width, height })
        await page.evaluate(() => { document.documentElement.style.fontSize = "200%" })
        await expect(value).toHaveCSS("font-size", rem * 32 + "px")
        await value.scrollIntoViewIfNeeded()
        await expect(value).toBeInViewport({ ratio: 0.99 })
        const overflow = await surface.evaluate(el =>
          [document.documentElement, el, ...el.querySelectorAll("*")]
            .filter(node => node.clientWidth > 1 && node.scrollWidth > node.clientWidth + 1)
            .map(node => node.tagName)
        )
        assert.deepEqual(overflow, [])
      }
    }

    await check(due, sheet, 1.5)
    // Traverse the scrollable bill rather than focusing an offscreen method directly.
    for (let step = 0; step < 20 && !(await payment.evaluate(el => el === document.activeElement)); step++)
      await page.keyboard.press("Tab")
    await expect(payment).toBeFocused()
    await expect(payment).toBeInViewport()
    await page.keyboard.press("Enter")
    await expect(dialog.getByRole("button").first()).toBeFocused()
    await page.evaluate(() => document.documentElement.style.removeProperty("font-size"))
    await check(amount, dialog, 1.25)
    await page.keyboard.press("Tab")
    const confirm = dialog.getByRole("button").last()
    await expect(confirm).toBeFocused()
    await expect(confirm).toBeInViewport()
    await expect(confirm).toContainText(expected)
    await expect(confirm).toContainText(card)
    await expect(confirm.locator("bdi.money")).toHaveCSS("font-size", "28px")
    await page.keyboard.press("Escape")
    await expect(payment).toBeFocused()
    await expect(payment).toBeInViewport()
    assert.deepEqual(state.posts, [])
    isolated.assertIsolated()
  })
}

async function workspace(isolated, language = "en") {
  const page = await isolated.context.newPage();
  await isolated.context.addCookies([{ name: "clickmenu-admin-language", value: language, url: baseURL }]);
  const start = Date.UTC(2026, 11, 15, 11, 0);
  const tables = ["5", "6", "7", "8", "9", "10", "11", "12", "13"].map((label, i) => ({
    id: firstOrderId.slice(0, -1) + (i + 1),
    label,
    qrStatus: i === 5 ? "inactive" : "active",
    qrVersion: 1,
    isActive: i !== 5,
    occupied: i % 3 !== 1,
    visitId: i % 3 === 1 ? null : secondOrderId,
    generation: "2",
    revision: "7",
    billRevision: "5",
    requested: i === 0,
    startedAt: start + i * 180000,
    count: 2,
    unfinished: i === 2 ? 1 : 0,
    pending: i === 2 ? 3000 : 0,
    accepted: i === 3 ? 0 : 12500,
  }));
  const state = { fail: false, revision: "7", posts: [], reset: [], lost: false };
  const mock = (path, json) => page.route("**" + path, (r) => r.fulfill({ json }));
  await mock("/api/me", { user: { name: "Staff" } });
  await mock("/api/admin/catalog", { revision: 0 });
  await mock("/api/admin/tables", { tables });
  await page.route("**/api/admin/tables/overview*", (r) =>
    state.fail
      ? r.fulfill({ status: 503, json: {} })
      : r.fulfill({
          json: {
            serverTime: start + 2700000,
            nextCursor: null,
            tables: tables.filter(t => t.isActive || t.occupied).map((t) => ({ ...t, tableId: t.id })),
          },
        }),
  );
  await page.route("**/api/admin/settlement?*", (r) => {
    const id = new URL(r.request().url()).searchParams.get("tableId");
    const t = tables.find((t) => t.id === id);
    const zero = t.accepted === 0;
    return r.fulfill({
      headers: recoveryHeaders(Number(id.slice(-1))),
      json: t.occupied
        ? {
            ...t,
            tableId: id,
            membership: false,
            expectedRevision: state.revision,
            outstanding: t.accepted,
            page: 0,
            eligible: !t.unfinished,
            rounds: [
              {
                number: 1,
                status: "completed",
                items: [
                  {
                    name: zero ? "Water" : "Chakchouka",
                    quantity: 1,
                    unit: zero ? 0 : t.unfinished ? 12500 : 9500,
                    total: zero ? 0 : t.unfinished ? 12500 : 9500,
                    options: zero ? [] : [{ name: "Harissa", price: 500 }],
                  },
                ],
              },
              {
                number: 2,
                status: t.unfinished ? "pending" : "completed",
                items: [
                  { name: "Thé à la menthe", quantity: 2, unit: zero ? 0 : 1500, total: zero ? 0 : 3000, options: [] },
                ],
              },
            ],
          }
        : null,
    });
  });
  await page.route("**/api/admin/settlement", (r) => {
    state.posts.push(r.request().postDataJSON());
    return state.lost ? r.abort() : r.fulfill({ json: { resourceId: secondOrderId } });
  });
  await page.route("**/api/admin/ownership/reset*", (r) => {
    if (r.request().method() === "POST") state.reset.push(r.request().postDataJSON());
    return r.fulfill({
      json: { tableId: firstOrderId, visitId: secondOrderId, generation: "2", expectedRevision: state.revision },
    });
  });
  return { page, state, tables };
}

test("service can still read occupied tables from an older server", async ({ isolated }) => {
  const { page, tables } = await workspace(isolated)
  const queries = []
  await page.route("**/api/admin/tables/overview*", route => {
    const params = new URL(route.request().url()).searchParams
    queries.push(params.has("service"))
    return params.has("service") ? route.fulfill({status:400,json:{}}) :
      route.fulfill({json:{tables:[{...tables[0],tableId:tables[0].id}],serverTime:Date.now(),nextCursor:null}})
  })
  await page.goto("/staff/tables")
  await expect(page.locator("[data-service-table]")).toHaveCount(1)
  // Strict Mode may cancel an initial read before handling its 400.
  assert.equal(queries[0], true)
  assert.equal(queries.at(-1), false)
  const before = queries.length
  tables[0].label = "Legacy refreshed"
  await page.evaluate(() => window.dispatchEvent(new Event("online")))
  await expect(page.locator("[data-service-table]")).toContainText("Legacy refreshed")
  assert.deepEqual(queries.slice(before), [true, false])
  isolated.assertIsolated()
})

test("service upgrade replaces legacy pagination and rejects delayed fallback", async ({ isolated }) => {
  const { page, tables } = await workspace(isolated)
  Object.assign(tables[5],{occupied:false,visitId:null})
  const queries = []
  const arrived = Promise.withResolvers()
  const release = Promise.withResolvers()
  let upgraded = false, hold = false
  await page.route("**/api/admin/tables/overview*", async route => {
    const params = new URL(route.request().url()).searchParams
    const modern = params.has("service")
    const cursor = params.get("cursor")
    queries.push([modern,cursor])
    if (modern && !upgraded) return route.fulfill({status:400,json:{}})
    if (!modern && hold) {
      arrived.resolve()
      await release.promise
    }
    const row = tables[modern ? 0 : cursor ? 1 : 5]
    return route.fulfill({json:{serverTime:Date.now(),tables:[{...row,tableId:row.id}],
      nextCursor: modern || cursor ? null : "legacy"}})
  })
  await page.goto("/staff/tables")
  const rows = page.locator("[data-service-table]")
  const next = page.getByRole("button",{name:"Next",exact:true})
  await expect(rows).toContainText("Table 10")
  await next.click()
  await expect(rows).toContainText("Table 6")
  assert.deepEqual(queries.at(-1),[false,"legacy"])
  const refresh = () => page.evaluate(() => window.dispatchEvent(new Event("online")))
  hold = true
  await refresh()
  await arrived.promise
  upgraded = true
  try {
    await page.getByRole("button",{name:"Previous",exact:true}).click()
    await expect(rows).toContainText("Table 5")
    assert.deepEqual(queries.at(-1),[true,null])
  } finally { release.resolve() }
  await expect(next).toHaveCount(0)
  await expect(rows).toHaveCount(1)
  await expect(rows).toContainText("Table 5")
  isolated.assertIsolated()
})

for (const status of [401,403,429,500,"offline"]) test("service errors never downgrade " + status, async ({ isolated }) => {
  const {page} = await workspace(isolated)
  const queries = []
  await page.route("**/api/admin/tables/overview*", route => {
    queries.push(new URL(route.request().url()).searchParams.get("service"))
    return status === "offline" ? route.abort() : route.fulfill({status,json:{}})
  })
  await page.goto("/staff/tables")
  await expect(page.getByRole("alert").filter({has:page.getByRole("button")} ).first()).toBeVisible()
  assert.ok(queries.length && queries.every(value => value === "1"))
  isolated.assertIsolated()
})

test("a late fallback clears stale service cursors before loading legacy page one", async ({ isolated }) => {
  const { page, tables } = await workspace(isolated)
  const legacy = Promise.withResolvers()
  const release = Promise.withResolvers()
  let rollback = false
  await page.route("**/api/admin/tables/overview*", async route => {
    const params = new URL(route.request().url()).searchParams
    if (rollback && params.has("service")) return route.fulfill({status:400,json:{}})
    if (!params.has("service")) {
      legacy.resolve(params.get("cursor"))
      await release.promise
    }
    const table = tables[params.has("cursor") ? 1 : 0]
    return route.fulfill({json:{tables:[{...table,tableId:table.id}],serverTime:Date.now(),nextCursor:"next"}})
  })
  await page.goto("/staff/tables")
  const next = page.getByRole("button", {name:"Next", exact:true})
  await next.click()
  await expect(page.locator("[data-service-table]")).toContainText("Table 6")
  rollback = true
  await page.evaluate(() => window.dispatchEvent(new Event("online")))
  try {
    assert.equal(await legacy.promise, null)
    await expect(next).toHaveCount(0)
    await expect(page.locator("[data-service-table]")).toHaveCount(0)
  } finally { release.resolve() }
  await expect(page.locator("[data-service-table]")).toContainText("Table 5")
  isolated.assertIsolated()
})

test("a delayed sibling refresh cannot erase a new table", async ({ isolated }) => {
  const { page, tables } = await workspace(isolated)
  const arrived = Promise.withResolvers()
  const release = Promise.withResolvers()
  const added = {...tables[0],id:"00000000-0000-4000-8000-000000000099",label:"Patio"}
  await page.goto("/staff/tables?manage=1")
  await page.getByRole("textbox",{name:"Table label"}).fill(added.label)
  const create = page.getByRole("button",{name:"Add table"})
  await expect(create).toBeEnabled()
  let reads = 0
  await page.route("**/api/admin/tables",async route => {
    if (route.request().method() === "POST")
      return route.fulfill({json:{table:added,url:baseURL + "/t/patio"}})
    if (++reads === 1) {
      arrived.resolve()
      await release.promise
      return route.fulfill({json:{tables}})
    }
    return route.fulfill({json:{tables:[...tables,added]}})
  })
  await page.evaluate(() => window.dispatchEvent(new StorageEvent("storage", {
    key:"thehood:table-qr-pending-rotation:v1",newValue:null,
  })))
  await arrived.promise
  await create.click()
  await expect(page.locator("[data-table-qr-code] svg")).toBeVisible()
  await page.getByRole("tab",{name:"Saved tables"}).click()
  const patio = page.locator("article input[maxlength='40']")
  const active = tables.filter(row => row.qrStatus === "active")
  await expect(patio).toHaveCount(active.length + 1)
  await expect(page.locator('article input[value="Patio"]')).toHaveCount(1)
  release.resolve()
  await expect.poll(() => reads).toBeGreaterThan(1)
  await expect(page.locator('article input[value="Patio"]')).toHaveCount(1)
  isolated.assertIsolated()
})

test("a sibling rotation invalidates an in-flight QR recovery", async ({ isolated }) => {
  const { page, tables } = await workspace(isolated)
  tables[0].qrVersion = 2
  const arrived = Promise.withResolvers()
  const release = Promise.withResolvers()
  const retired = baseURL + "/t/retired"
  await page.route("**/api/admin/tables/*/recover",async route => {
    arrived.resolve()
    await release.promise
    return route.fulfill({json:{url:retired,qrVersion:2}})
  })
  await page.goto("/staff/tables?manage=1")
  await page.getByRole("tab",{name:"Saved tables"}).click()
  const recover = page.getByRole("button",{name:"Recover current QR"})
  await recover.click()
  await arrived.promise
  await page.evaluate(tableId => window.dispatchEvent(new StorageEvent("storage", {
    key:"thehood:table-qr-pending-rotation:v1",newValue:JSON.stringify({tableId}),
  })),tables[0].id)
  release.resolve()
  await expect(recover).toBeEnabled()
  await expect(page.getByText(retired,{exact:true})).toHaveCount(0)
  await expect(page.locator("[data-table-qr-code]")).toHaveCount(0)
  isolated.assertIsolated()
})

test("settlement reload while confirming keeps the same attempt across staff turnover", async ({isolated,browser}) => {
  const peer = await createBrowserSession(browser)
  try {
    const a = await workspace(isolated)
    const b = await workspace(peer)
    const posts = []
    const entered = Promise.withResolvers()
    const release = Promise.withResolvers()
    const sheet = page => page.locator('[data-slot="sheet-content"]')
    const open = async page => {
      await page.goto("/staff/tables")
      await page.locator("[data-service-table]").first().click()
    }
    await a.page.route("**/api/admin/settlement", async route => {
      const request = route.request()
      posts.push([request.headers()["idempotency-key"],request.postData()])
      if (posts.length === 1) {
        entered.resolve()
        await release.promise
      }
      return route.fulfill({json:{resourceId:secondOrderId}})
    })
    await Promise.all([open(a.page),open(b.page)])
    await sheet(a.page).getByRole("button",{name:"Card", exact:true}).click()
    await confirmAction(a.page)
    await entered.promise
    await a.page.reload()
    release.resolve()
    await a.page.locator("[data-service-table]").first().click()
    await sheet(a.page).getByRole("button",{name:"Retry confirmation"}).click()
    await expect(sheet(a.page).getByText("Session closed")).toBeVisible()
    assert.equal(posts.length,2)
    assert.ok(posts[0][0])
    assert.deepEqual(posts[0],posts[1])
    b.tables[0].occupied = false
    await b.page.evaluate(() => window.dispatchEvent(new Event("online")))
    await expect(sheet(b.page).getByText(/The bill changed/)).toBeVisible()
    await expect(sheet(b.page).getByRole("button",{name:"Card",exact:true})).toHaveCount(0)
    assert.equal(b.state.posts.length,0)
    peer.assertIsolated()
    isolated.assertIsolated()
  } finally { await peer.context.close() }
})

for (const method of ["Cash", "Card", "Other", "Close unpaid", "Close zero balance"]) {
  test("open settlement turns over after " + method, async ({ isolated }) => {
    const { page, tables, state } = await workspace(isolated)
    const zero = method === "Close zero balance"
    const index = zero ? 3 : 0
    const table = tables[index]
    const sheet = page.locator('[data-slot="sheet-content"]')
    const button = name => sheet.getByRole("button", {name, exact:true})
    const closed = sheet.getByText("Session closed")
    const arrived = Promise.withResolvers()
    const release = Promise.withResolvers()
    await page.route("**/api/admin/settlement", async route => {
      state.posts.push(route.request().postDataJSON())
      arrived.resolve()
      await release.promise
      table.occupied = false
      return zero ? route.abort() : route.fulfill({json:{resourceId:secondOrderId}})
    })
    await page.route("**/api/admin/settlement?visitId=*", route => route.fulfill({json:{
      visitId:secondOrderId,tableId:table.id,outcome:"zero",finalAmount:0,closedAt:Date.now(),
    }}))
    await page.goto("/staff/tables")
    await page.locator("[data-service-table]").nth(index).click()
    if (method === "Close unpaid") {
      await sheet.locator("summary").filter({hasText:method}).click()
      await expect(button(method)).toBeDisabled()
      await sheet.getByLabel("Reason for unpaid departure").fill("Guest left")
    }
    await button(method).click()
    await confirmAction(page)
    await arrived.promise
    const online = () => page.evaluate(() => window.dispatchEvent(new Event("online")))
    const overview = page.waitForResponse(r => r.url().includes("/api/admin/tables/overview"))
    await online()
    await overview
    release.resolve()
    await expect(closed).toBeVisible()
    for (let turn = 0; turn < 3; turn++) {
      if (turn === 2) Object.assign(table,{occupied:true,visitId:firstOrderId,generation:"3",accepted:18750})
      const polled = page.waitForResponse(r => r.url().includes("/api/admin/settlement?tableId="))
      await online()
      const response = await polled
      assert.equal((await response.json())?.visitId ?? null, turn === 2 ? firstOrderId : null)
      if (turn < 2) {
        await expect(closed).toBeVisible()
        await expect(sheet.getByText(secondOrderId.slice(0,8),{exact:true})).toBeVisible()
      }
    }
    await expect(closed).toHaveCount(0)
    await expect(sheet.locator("strong .money")).toContainText("18.750")
    for (const name of ["Cash","Card","Other"]) await expect(button(name)).toBeEnabled()
    assert.equal(state.posts.length,1)
    assert.equal(state.posts[0].visitId,secondOrderId)
    assert.equal(state.posts[0].amount,zero ? 0 : 12500)
    isolated.assertIsolated()
  })
}

test("verified zero receipt survives polling until the next party", async ({ isolated }) => {
  const { page, tables } = await workspace(isolated)
  const table = tables[3]
  await page.clock.install()
  let submissions = 0
  const arrived = Promise.withResolvers()
  const release = Promise.withResolvers()
  await page.route("**/api/admin/settlement",async route => {
    submissions++
    arrived.resolve()
    await release.promise
    return route.fulfill({json:{resourceId:secondOrderId}})
  })
  await page.route("**/api/admin/settlement?visitId=*",route => route.fulfill({json:{
    visitId:secondOrderId,tableId:table.id,outcome:"zero",finalAmount:0,closedAt:Date.now(),
  }}))
  await page.goto("/staff/tables")
  const card = page.locator("[data-service-table]").nth(3)
  const sheet = page.locator('[data-slot="sheet-content"]')
  await card.click()
  await sheet.getByRole("button",{name:"Close zero balance"}).click()
  await confirmAction(page)
  await arrived.promise
  await page.keyboard.press("Escape")
  await expect(sheet).toHaveCount(0)
  table.occupied = false
  const finished = page.waitForResponse(r => r.url().endsWith("/api/admin/settlement"))
  release.resolve()
  await (await finished).finished()
  await card.click()
  const closed = sheet.getByText("Session closed")
  await expect(closed).toBeVisible()
  const poll = async () => {
    const response = page.waitForResponse(r => r.url().includes("/api/admin/settlement?tableId="))
    await page.evaluate(() => window.dispatchEvent(new Event("online")))
    await (await response).finished()
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
  }
  await poll()
  await expect(closed).toBeVisible()
  await expect(sheet.getByText(secondOrderId.slice(0,8),{exact:true})).toBeVisible()
  const receipt = sheet.getByText(secondOrderId.slice(0,8),{exact:true})
  const pattern = "**/api/admin/settlement?tableId=*"
  for (const failure of [500,503,"failed","timedout","internetdisconnected"]) {
    const failed = typeof failure === "string"
    await page.route(pattern, r => failed ? r.abort(failure) : r.fulfill({status:failure,json:{}}), {times:1})
    if (failed) {
      const aborted = page.waitForEvent("requestfailed", r => r.url().includes("/api/admin/settlement?tableId="))
      await page.evaluate(() => window.dispatchEvent(new Event("online")))
      await aborted
    } else await poll()
    await expect(sheet.locator('[role="status"].bg-admin-error-bg')).toBeVisible()
    assert.equal(await closed.isVisible(),true)
    assert.equal(await receipt.isVisible(),true)
    const resumed = page.waitForResponse(r => r.url().includes("/api/admin/settlement?tableId="))
    await page.clock.fastForward(6001)
    await resumed
    await expect(sheet.locator('[role="status"].bg-admin-error-bg')).toHaveCount(0)
    await expect(receipt).toBeVisible()
  }
  Object.assign(table,{occupied:true,visitId:firstOrderId,accepted:12500})
  await poll()
  await expect(receipt).toHaveCount(0)
  for (const method of ["Cash","Card","Other"])
    await expect(sheet.getByRole("button",{name:method,exact:true})).toBeEnabled()
  assert.equal(submissions,1)
  await expect(sheet.getByRole("button",{name:"Cash",exact:true})).toBeVisible()
  await expect(closed).toHaveCount(0)
  isolated.assertIsolated()
})

for (const failure of [401,403,"scope"]) test("settlement receipt clears on access change " + failure, async ({isolated}) => {
  const {page,tables,state} = await workspace(isolated)
  await page.goto("/staff/tables")
  await page.locator("[data-service-table]").first().click()
  const sheet = page.locator('[data-slot="sheet-content"]')
  await sheet.getByRole("button",{name:"Cash",exact:true}).click()
  await confirmAction(page)
  const closed = sheet.getByText("Session closed")
  await expect(closed).toBeVisible()
  tables[0].occupied = false
  await page.route("**/api/admin/settlement?tableId=*", r => r.fulfill(failure === "scope"
    ? {headers:recoveryHeaders(8),json:null} : {status:failure,json:{}}))
  await page.evaluate(() => window.dispatchEvent(new Event("online")))
  await expect(sheet.locator('[role="status"].bg-admin-error-bg')).toBeVisible()
  await expect(closed).toHaveCount(0)
  await expect(sheet.getByText(secondOrderId.slice(0,8),{exact:true})).toHaveCount(0)
  assert.equal(state.posts.length,1)
  isolated.assertIsolated()
})

for (const outcome of ["rename","rotation rename","rotate","inactive","deleted","missing"]) test("pending QR snapshot " + outcome, async ({ isolated }) => {
  const {page,tables} = await workspace(isolated)
  const row = tables[0]
  row.qrVersion = 2
  const url = baseURL + "/t/" + tokenA
  const arrived = Promise.withResolvers()
  const release = Promise.withResolvers()
  const rotating = outcome === "rotation rename"
  const version = rotating ? 3 : 2
  await page.route("**/api/admin/tables/*/" + (rotating ? "rotate" : "recover"), async route => {
    arrived.resolve()
    await release.promise
    return route.fulfill({json:{url,qrVersion:version,recovered:!rotating}})
  })
  await page.goto("/staff/tables?manage=1")
  await page.getByRole("tab",{name:"Saved tables"}).click()
  const labels = page.locator("article input[maxlength='40']")
  await labels.nth(1).fill("Unrelated draft")
  if (rotating) page.once("dialog", dialog => dialog.accept())
  await page.getByRole("button",{name:rotating ? "Rotate QR code" : "Recover current QR"}).first().click()
  await arrived.promise
  const peer = await isolated.context.newPage()
  await peer.route("**/storage-peer", route => route.fulfill({contentType:"text/html",body:"<title>Peer</title>"}))
  await peer.goto("/storage-peer")
  const sync = () => peer.evaluate(tableId => {
    const key = "thehood:table-qr-pending-rotation:v1"
    localStorage.setItem(key, JSON.stringify({tableId}))
    localStorage.removeItem(key)
  },tables.at(-1).id)
  if (rotating) row.qrVersion = version
  row.label = "Patio"
  await sync()
  await expect(labels.first()).toHaveValue("Patio")
  row.label = "West Patio"
  if (outcome === "rotate") row.qrVersion++
  if (outcome === "inactive" || outcome === "deleted") Object.assign(row,{isActive:false,qrStatus:outcome})
  if (outcome === "missing") tables.shift()
  await sync()
  const visible = ["rename","rotate","rotation rename"].includes(outcome)
  await expect(labels.first()).toHaveValue(visible ? "West Patio" : "Unrelated draft")
  release.resolve()
  if (!outcome.endsWith("rename")) await expect(page.getByRole("button",{name:"Deactivate",exact:true}).first()).toBeEnabled()
  const drawer = page.getByRole("dialog")
  if (outcome.endsWith("rename")) {
    await expect(drawer.locator("#table-qr-url")).toHaveValue(url)
    await expect(drawer.locator("h2").last()).toHaveText(row.label)
    const download = page.waitForEvent("download")
    await drawer.getByRole("button",{name:"Download QR"}).click()
    assert.equal((await download).suggestedFilename(),"west-patio-qr.svg")
    await page.keyboard.press("Escape")
    await expect(labels.nth(1)).toHaveValue("Unrelated draft")
    await expect(page.locator("article").first().locator("bdi")).toHaveText(String(version))
    await page.getByRole("tab").first().click()
    await expect(page.locator("[data-table-qr-card] h3")).toHaveText(row.label)
  } else {
    await expect(drawer).toHaveCount(0)
    await expect(page.locator("article input[readonly]")).toHaveCount(0)
    await page.getByRole("tab").first().click()
    await expect(page.locator("[data-table-qr-code]")).toHaveCount(0)
  }
  isolated.assertIsolated()
})

test("retained QR follows authoritative rename until deactivation", async ({ isolated }) => {
  const { page, tables } = await workspace(isolated)
  const row = tables[0]
  row.qrVersion = 2
  const url = baseURL + "/t/" + tokenA
  let recoveries = 0
  await page.route("**/api/admin/tables/*/recover", route => {
    recoveries++
    return route.fulfill({json:{url,qrVersion:2}})
  })
  await page.goto("/staff/tables?manage=1")
  const saved = page.getByRole("tab",{name:"Saved tables"})
  await saved.click()
  const labels = page.locator("article input[maxlength='40']")
  await labels.nth(1).fill("My draft")
  await page.getByRole("button",{name:"Recover current QR"}).click()
  const drawer = page.getByRole("dialog")
  await expect(drawer.locator("#table-qr-url")).toHaveValue(url)
  const refresh = () => page.evaluate(() => window.dispatchEvent(new StorageEvent("storage", {
    key:"thehood:table-qr-pending-rotation:v1",newValue:null,
  })))
  row.label = "West Patio"
  await refresh()
  await expect(labels.first()).toHaveValue(row.label)
  await expect(drawer.locator("h2").last()).toHaveText(row.label)
  await expect(drawer.locator("#table-qr-url")).toHaveValue(url)
  const download = page.waitForEvent("download")
  await drawer.getByRole("button",{name:"Download QR"}).click()
  assert.equal((await download).suggestedFilename(),"west-patio-qr.svg")
  await page.keyboard.press("Escape")
  await expect(drawer).toBeHidden()
  await expect(labels.nth(1)).toHaveValue("My draft")
  const card = page.locator("article").first()
  await expect(card.locator("input[readonly]")).toHaveValue(url)
  await expect(card.locator("bdi")).toHaveText("2")
  await page.getByRole("tab").first().click()
  await expect(page.locator("[data-table-qr-card] h3")).toHaveText(row.label)
  Object.assign(row,{qrStatus:"inactive",isActive:false})
  await refresh()
  await expect(page.locator("[data-table-qr-code]")).toHaveCount(0)
  await expect(page.getByText(url,{exact:true})).toHaveCount(0)
  assert.equal(recoveries,1)
  isolated.assertIsolated()
})

test("cross-tab QR refresh keeps edits but updates clean and new labels", async ({ isolated }) => {
  const { page, tables } = await workspace(isolated)
  await page.goto("/staff/tables?manage=1")
  await page.getByRole("tab", {name:"Saved tables"}).click()
  const inputs = page.locator("article input[maxlength='40']")
  await inputs.first().fill("Patio draft")
  await page.route("**/api/admin/tables", route => route.fulfill({json:{tables:[
    tables[0], {...tables[1],label:"Renamed"}, {...tables[2],label:"New table",id:"00000000-0000-4000-8000-000000000099"},
  ]}}))
  await page.evaluate(() => window.dispatchEvent(new StorageEvent("storage", {
    key:"thehood:table-qr-pending-rotation:v1",newValue:null,
  })))
  await expect(inputs).toHaveCount(3)
  await expect(inputs.nth(1)).toHaveValue("Renamed")
  await expect(inputs.nth(2)).toHaveValue("New table")
  await expect(inputs.first()).toHaveValue("Patio draft")
  isolated.assertIsolated()
})

for (const status of [200, 409]) {
  test("dismissed settlement keeps its attempt after late " + status, async ({ isolated }) => {
    const { page } = await workspace(isolated)
    const arrived = Promise.withResolvers()
    const release = Promise.withResolvers()
    const posts = []
    await page.route("**/api/admin/settlement", async route => {
      const request = route.request()
      posts.push([request.headers()["idempotency-key"], request.postData()])
      arrived.resolve()
      await release.promise
      return route.fulfill({status,json:{resourceId:secondOrderId}})
    })
    await page.goto("/staff/tables")
    const first = page.locator("[data-service-table]").first()
    const sheet = page.locator('[data-slot="sheet-content"]')
    await first.click()
    await sheet.getByRole("button",{name:"Cash",exact:true}).click()
    await confirmAction(page)
    await arrived.promise
    await page.keyboard.press("Escape")
    await expect(sheet).toHaveCount(0)
    const finished = page.waitForResponse(r => r.url().endsWith("/api/admin/settlement") && r.request().method() === "POST")
    release.resolve()
    await (await finished).finished()
    await first.click()
    await sheet.getByRole("button",{name:"Retry confirmation"}).click()
    await expect(sheet.getByText(status === 200 ? "Session closed" : /The bill changed/)).toBeVisible()
    assert.equal(posts.length,2)
    assert.deepEqual(posts[1],posts[0])
    isolated.assertIsolated()
  })
}

function mockTables(page, ids) {
  return page.route("**/api/admin/tables/overview*", (r) =>
    r.fulfill({
      json: {
        tables: ids.map((tableId, i) => ({
          tableId,
          label: String(5 + i),
          qrStatus: "active",
          occupied: i === 0,
          accepted: 10000,
          count: 1,
          unfinished: 0,
          startedAt: null,
          visitId: secondOrderId,
        })),
        serverTime: Date.now(),
        nextCursor: null,
      },
    }),
  );
}

async function confirmAction(page) {
  const dialog = page.locator('[data-slot="dialog-content"]');
  await expect(dialog.getByRole("button").first()).toBeFocused();
  await dialog.getByRole("button").last().click();
}

test("Workspace responsive service, bill and safe keyboard confirmation", async ({ isolated }) => {
  test.setTimeout(120000);
  for (const lang of ["en", "fr", "ar"]) {
    const { page, state } = await workspace(isolated, lang);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/staff/tables");
    const cards = page.locator("[data-service-table]");
    const sheet = page.locator('[data-slot="sheet-content"]');
    const dialog = page.locator('[data-slot="dialog-content"]');
    await expect(cards).toHaveCount(9);
    for (const width of [320, 375, 390, 430, 768, 1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: width > 500 ? 940 : 820 });
      const fits = async () =>
        assert.deepEqual(
          await page.evaluate(() =>
            [
              document.documentElement,
              ...document.querySelectorAll(
                '[data-slot="sheet-content"],[data-slot="dialog-content"],[data-service-table],.money',
              ),
            ]
              .filter((e) => e.scrollWidth > e.clientWidth + 1 && e.clientWidth)
              .map((e) => e.outerHTML.slice(0, 100)),
          ),
          [],
        );
      await fits();
      await cards.first().click();
      await expect(sheet.getByText("Chakchouka")).toBeVisible();
      await fits();
      const box = await sheet.boundingBox();
      assert.equal(lang === "ar" ? box.x : box.x + box.width, lang === "ar" ? 0 : width);
      if (width <= 430) assert.equal(box.width, width);
      await sheet.locator("fieldset button").first().click();
      await expect(dialog.getByRole("button").first()).toBeFocused();
      await fits();
      await page.keyboard.press("Shift+Tab");
      await expect(dialog.getByRole("button").last()).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await page.keyboard.press("Escape");
      await expect(cards.first()).toBeFocused();
    }
    assert.equal(state.posts.length, 0);

    await page.close();
  }
  isolated.assertIsolated();
});

test("Workspace recovery, blocking work, reset and overview interruption", async ({ isolated }) => {
  const { page, state, tables } = await workspace(isolated);
  const occupied = tables.find(t => t.qrStatus === "inactive");
  Object.assign(occupied, { occupied: true, visitId: secondOrderId });
  const deleted = tables.find(t => !t.occupied && t.label === "12");
  Object.assign(deleted, { qrStatus: "deleted", isActive: false });
  const service = tables.filter(t => t.isActive || t.occupied);
  await page.setViewportSize({ width: 375, height: 820 });
  await page.goto("/staff/tables");
  const cards = page.locator("[data-service-table]");
  const close = async () => {
    await page.keyboard.press("Escape");
    await expect(page.locator('[data-slot="sheet-content"]')).toHaveCount(0);
  };
  const button = (name) => page.getByRole("button", { name, exact: true });
  await expect(cards).toHaveCount(service.length);
  await expect(cards.filter({hasText:"Table " + occupied.label})).toContainText("Occupied");
  await expect(cards.filter({hasText:"Table " + deleted.label})).toHaveCount(0);
  await cards.nth(1).click();
  await expect(page.getByText("Table available")).toBeVisible();
  await close();
  await cards.nth(2).click();
  await expect(page.getByText(/Unfinished orders/)).toBeVisible();
  await expect(button("Card")).toHaveCount(0);
  await close();
  await cards.nth(3).click();
  await button("Close zero balance").click();
  await confirmAction(page);
  await expect(page.getByText("Session closed")).toBeVisible();
  assert.equal(state.posts[0].amount, 0);
  await close();
  await cards.first().click();
  await page.locator("summary").filter({ hasText: "Reset ordering device" }).click();
  await button("Reset ordering device").click();
  await confirmAction(page);
  await expect(page.getByText(/Ordering device reset/)).toBeVisible();
  assert.deepEqual(state.reset, [
    { tableId: firstOrderId, visitId: secondOrderId, generation: "2", expectedRevision: "7", confirmed: true },
  ]);
  await close();
  await cards.first().click();
  await page.locator("summary").filter({ hasText: "Close unpaid" }).click();
  await page.getByLabel("Reason for unpaid departure").fill("Guests left before paying");
  await button("Close unpaid").click();
  state.lost = true;
  await confirmAction(page);
  await expect(button("Retry confirmation")).toBeVisible();
  await close();
  state.fail = true;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByText(/may be out of date/)).toBeVisible();
  await expect(cards).toHaveCount(service.length);
  await page.reload();
  await expect(page.getByText("Table status unavailable")).toBeVisible();
  await expect(cards).toHaveCount(0);
  state.fail = false;
  await button("Retry loading").click();
  await expect(cards).toHaveCount(service.length);
  await page.getByRole("link", { name: "Manage", exact: true }).click();
  await page.getByRole("tab", { name: "Saved tables" }).click();
  const rows = page.locator("article");
  await expect(rows).toHaveCount(tables.filter(t => t.qrStatus === "active").length);
  for (const table of tables)
    await expect(rows.locator(`input[value="${table.label}"]`)).toHaveCount(table.isActive ? 1 : 0);
  await page.getByRole("checkbox").check();
  await expect(rows).toHaveCount(tables.length);
  await expect(page.getByRole("button", {name:"Activate", exact:true})).toBeVisible();
  await expect(page.getByRole("button", {name:"Generate new QR", exact:true})).toBeVisible();
  isolated.assertIsolated();
});

test("Workspace pages retain whole totals and stale confirmations cannot target a new bill", async ({ isolated }) => {
  const { page, state, tables } = await workspace(isolated);
  let reads = 0;
  const routes = [];
  let label = "Terrasse côté jardin طاولة 12 · Patio";
  await page.route("**/api/admin/tables/overview*", (route) => {
    const cursor = new URL(route.request().url()).searchParams.get("cursor");
    routes.push(cursor);
    const table = cursor ? tables[1] : { ...tables[0], label };
    return route.fulfill({
      json: {
        serverTime: Date.now(),
        nextCursor: cursor ? null : "more",
        tables: [{ ...table, tableId: table.id, accepted: 123456789, count: 11 }],
      },
    });
  });
  await page.route("**/api/admin/settlement?*", (route) => {
    reads++;
    const index = Number(new URL(route.request().url()).searchParams.get("page"));
    return route.fulfill({
      headers: recoveryHeaders(1),
      json: {
        tableId: firstOrderId,
        visitId: secondOrderId,
        generation: "2",
        expectedRevision: "7",
        membership: false,
        billRevision: state.revision,
        label,
        accepted: 123456789,
        pending: 0,
        outstanding: 123456789,
        eligible: true,
        count: 11,
        page: index,
        unfinished: 0,
        rounds: Array.from({ length: index ? 1 : 10 }, (_, i) => ({
          number: index * 10 + i + 1,
          status: "completed",
          items: [
            {
              name: "Crème brûlée à la fleur d’oranger · زهر البرتقال",
              quantity: 1,
              unit: index ? 123456789 : 0,
              total: index ? 123456789 : 0,
              options: [],
            },
          ],
        })),
      },
    });
  });
  await page.setViewportSize({ width: 320, height: 710 });
  await page.goto("/staff/tables");
  const btn = (name) => page.getByRole("button", { name, exact: true });
  await btn("Next").click();
  await expect(page.getByText("Table 6", { exact: true })).toBeVisible();
  await btn("Previous").click();
  await expect(page.getByText(label)).toBeVisible();
  assert.ok(routes.includes("more"));
  assert.equal(reads, 0);
  await page.locator("[data-service-table]").click();
  const sheet = page.locator('[data-slot="sheet-content"]');
  const total = sheet.locator("strong .money");
  await expect(total).toHaveText(/123.*456\.789 TND/);
  await btn("Next").click();
  await expect(sheet.getByText("Round 11")).toBeVisible();
  await expect(total).toHaveText(/123.*456\.789 TND/);
  await expect(btn("Previous")).toBeVisible();
  label = "Upper terrace";
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(sheet.locator('[data-slot="sheet-title"]')).toHaveText(label);
  await btn("Review bill").click();
  await expect(sheet.getByText("Round 11")).toBeVisible();
  await btn("Other").click();
  await expect(btn("Cancel")).toBeFocused();
  const assertBillFits = async () =>
    assert.equal(
      await page.evaluate(() =>
        [
          ...document.querySelectorAll(
            '[data-slot="sheet-content"],[data-slot="dialog-content"],[data-slot="sheet-content"] div,[data-slot="dialog-content"] button',
          ),
        ].every((e) => e.scrollWidth <= e.clientWidth),
      ),
      true,
    );
  await assertBillFits();
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  await assertBillFits();
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "";
  });
  state.revision = "8";
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByText(/The bill changed/)).toBeVisible();
  await expect(btn("Cancel")).toHaveCount(0);
  assert.equal(state.posts.length, 0);
  await btn("Review bill").click();
  state.revision = "9";
  await page.locator("summary").filter({ hasText: "Reset ordering device" }).click();
  await btn("Reset ordering device").click();
  await expect(page.getByText(/The bill changed/)).toBeVisible();
  assert.equal(state.reset.length, 0);
  isolated.assertIsolated();
});

test("Workspace duplicate confirmation and bill-request refresh keep one target", async ({ isolated }) => {
  const { page, tables } = await workspace(isolated);
  await page.setViewportSize({ width: 375, height: 820 });
  await page.goto("/staff/tables");
  const cards = page.locator("[data-service-table]");
  await expect(cards.first()).toContainText("Bill requested");
  const previous = await cards.nth(1).boundingBox();
  tables[0].requested = false;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(cards.first().getByText("Bill requested")).toBeHidden();
  assert.deepEqual(await cards.nth(1).boundingBox(), previous);
  const calls = [];
  const gate = Promise.withResolvers();
  await page.route("**/api/admin/settlement", async (route) => {
    calls.push(route.request().postDataJSON());
    await gate.promise;
    await route.fulfill({ json: { resourceId: secondOrderId } });
  });
  await cards.first().click();
  await page.getByRole("button", { name: "Cash" }).click();
  const confirm = page.locator('[data-slot="dialog-content"] button').last();
  await confirm.evaluate((button) => {
    button.click();
    button.click();
  });
  await expect.poll(() => calls.length).toBe(1);
  gate.resolve();
  await expect(page.getByText("Session closed")).toBeVisible();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, "cash");
  isolated.assertIsolated();
});


test("Workspace distinguishes empty, rate limited and expired access", async ({ isolated }) => {
  const { page, tables } = await workspace(isolated);
  let status = 200,
    empty = true,
    reads = 0;
  await page.route("**/api/admin/tables/overview*", (r) => {
    reads++;
    return r.fulfill({
      status,
      headers: status === 429 ? { "Retry-After": "30" } : {},
      json: {
        tables: empty ? [] : tables.map((t) => ({ ...t, tableId: t.id })),
        serverTime: Date.now(),
        nextCursor: null,
      },
    });
  });
  await page.goto("/staff/tables");
  await expect(page.getByText(/No tables yet/)).toBeVisible();
  empty = false;
  const refresh = () => page.evaluate(() => window.dispatchEvent(new Event("online")));
  await refresh();
  const cards = page.locator("[data-service-table]");
  await expect(cards).toHaveCount(9);
  status = 429;
  await refresh();
  await expect(page.getByText(/may be out of date/)).toBeVisible();
  const count = reads;
  await page.getByRole("button", { name: "Retry loading" }).click();
  await refresh();
  assert.equal(reads, count);
  status = 200;
  await page.reload();
  await cards.first().click();
  await expect(page.getByRole("button", { name: "Cash" })).toBeVisible();
  status = 401;
  await refresh();
  await expect(page.getByText("Table status unavailable")).toBeVisible();
  await expect(cards).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  isolated.assertIsolated();
});

test("Table rename updates the mounted drawer without rebinding a confirmation or recovery", async ({ isolated }) => {
  const { page, tables, state } = await workspace(isolated);
  const table = tables[0];
  const refresh = () => page.evaluate(() => window.dispatchEvent(new Event("online")));
  const sheet = page.locator('[data-slot="sheet-content"]');
  const title = sheet.locator('[data-slot="sheet-title"]');
  const dialog = page.locator('[data-slot="dialog-content"]');
  const button = (name) => sheet.getByRole("button", { name, exact: true });
  await page.goto("/staff/tables");
  await page.locator("[data-service-table]").first().click();
  await expect(title).toHaveText("Table 5");
  await expect(button("Cash")).toBeVisible();
  const mounted = await sheet.locator("section[aria-busy]").elementHandle();

  // Another staff client edits the persisted label seen by both protected reads.
  table.label = "Terrace";
  await refresh();
  await button("Review bill").click();
  await button("Cash").click();
  await expect(dialog.getByRole("heading")).toContainText("Terrace");
  await expect(title).toHaveText("Terrace");
  table.label = "Garden";
  await refresh();
  await expect(dialog).toHaveCount(0);
  await expect(title).toHaveText("Garden");
  await expect(page.getByText(/The bill changed/)).toBeVisible();
  assert.equal(state.posts.length, 0);

  await button("Review bill").click();
  await button("Card").click();
  state.lost = true;
  await confirmAction(page);
  await expect(button("Retry confirmation")).toBeVisible();
  const saved = () => page.evaluate(() => JSON.stringify(sessionStorage));
  const original = await saved();
  assert.equal(original.includes("Garden"), false);
  table.label = "Patio";
  await refresh();
  await expect(title).toHaveText("Patio");
  await expect(sheet.getByText(/Previous confirmation · Garden/)).toBeVisible();
  table.visitId = firstOrderId;
  table.generation = "4";
  table.label = "Patio North";
  await refresh();
  await expect(title).toHaveText("Patio North");
  await expect(sheet.getByText(/Previous confirmation · Garden/)).toBeVisible();
  assert.equal(await mounted.evaluate((node) => node.isConnected), true);
  assert.equal(await saved(), original);
  assert.equal(state.posts.length, 1);
  state.lost = false;
  await button("Retry confirmation").click();
  await expect(sheet.getByText("Session closed")).toBeVisible();
  assert.equal(state.posts[0].visitId, secondOrderId);
  assert.deepEqual(state.posts[1], state.posts[0]);
  isolated.assertIsolated();
});

test("Table rename survives a failed overview and wraps a long Arabic label", async ({ isolated }) => {
  const { page, tables, state } = await workspace(isolated, "ar");
  await page.setViewportSize({ width: 320, height: 820 });
  await page.goto("/staff/tables");
  await page.locator("[data-service-table]").first().click();
  const sheet = page.locator('[data-slot="sheet-content"]');
  const title = sheet.locator('[data-slot="sheet-title"]');
  await expect(sheet.getByText("Chakchouka")).toBeVisible();
  state.fail = true;
  tables[0].label = "الشرفة المطلة على الحديقة · Terrace 5";
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.locator("main [role=alert]")).toBeAttached();
  await expect(title).toHaveText("طاولة 5");
  state.fail = false;
  await expect(title).toHaveText(tables[0].label, { timeout: 12000 });
  assert.equal(await sheet.evaluate((node) => node.scrollWidth <= node.clientWidth), true);
  assert.equal(state.posts.length, 0);
  isolated.assertIsolated();
});

async function serviceQueue(isolated, language, width, height) {
  await isolated.context.addCookies([{name:"clickmenu-admin-language", value:language, url:baseURL}])
  const page = await isolated.context.newPage()
  await page.setViewportSize({ width, height })
  await page.emulateMedia({ reducedMotion:"reduce" })
  await page.clock.setFixedTime(new Date("2026-12-15T11:42:00Z"))
  const lines = [
    ["Shakshuka", ["Extra egg", "Harissa"], 12500],
    ["Poulet grillé au citron confit et aux herbes fraîches", ["Salade verte", "Sauce à part"], 18600],
    ["Mint tea · شاي بالنعناع", ["Sans sucre"], 3500],
    ["Brik à l’œuf", [], 6800],
  ]
  const tickets = ["pending","pending","confirmed","preparing","confirmed","preparing"].map((status,i)=>{
    const items = [lines[i%4], lines[(i+2)%4]].map(([productName,options,price],j)=>({
      productName, options, quantity:j+1, lineTotalMillimes:price*(j+1),
    }))
    return { orderId:(12345670+i)+firstOrderId.slice(8), status, session:true, locked:false, revision:1,
      tableLabel:["5","8","5","12","4","9"][i], customerName:null,
      customerNotes:i===1?"Sans oignons, s’il vous plaît. الصلصة على الجانب":null,
      totalMillimes:items.reduce((sum,item)=>sum+item.lineTotalMillimes,0), items,
      createdAt:String(Date.parse("2026-12-15T11:40:00Z")-i*120000) }
  })
  let empty = false, offline = false
  await page.route("**/api/me",r=>r.fulfill({json:{user:{name:"Staff"}}}))
  await page.route("**/api/admin/catalog",r=>r.fulfill({json:{revision:0}}))
  await page.route("**/api/admin/dine-in/orders/summary",r=>r.fulfill({json:{
    pendingCount:empty?0:2, preparingCount:empty?0:2, todayDoneOrderCount:6, todayInKitchenTotalMillimes:empty?0:54000,
    todayTotalMillimes:128500,latestPendingOrder:null,billRequests:[],
  }}))
  await page.route("**/api/admin/dine-in/orders?*",r=>offline?r.fulfill({status:503}):r.fulfill({
    json:{orders:empty?[]:tickets,pagination:{limit:25,nextCursor:null}},
  }))
  await page.goto("/staff/orders")
  const ticket = page.locator("ol > li").first()
  const primary = ticket.getByRole("button",{name:/^Confirm order$|^Confirmer la commande$|^تأكيد الطلب$/})
  await expect(primary).toBeVisible()
  await page.evaluate(()=>document.fonts.ready)
  return {page,ticket,primary, setOffline(value){offline=value},clear(){empty=true}}
}

// Same synthetic service across baseline, visual review and ongoing layout checks.
for (const [language, width, height] of [
  ["en",375,820], ["fr",375,820], ["ar",375,820], ["en",320,720], ["ar",390,844],
  ["fr",768,1024], ["en",1024,768], ["en",1280,860], ["en",1440,940],
]) test(`E1 service ${language} ${width}`, width === 1440 ? { tag: "@workflow" } : {}, async ({isolated}) => {
  const {page,ticket,primary,setOffline,clear}=await serviceQueue(isolated,language,width,height)
  const top = Math.round((await ticket.boundingBox()).y)
  const action = Math.round((await primary.boundingBox()).y)
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  if (width===375) assert.ok(top<=273 && action<700, `Ticket starts at ${top}px, action at ${action}px`)
  if (width===320) {
    await page.evaluate(()=>{ document.documentElement.style.fontSize="200%" })
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await expect(primary).toBeVisible()
  }
  if (width===1440) {
    await page.getByRole("button",{name:"Sound off"}).click()
    await primary.focus()
    await page.keyboard.press("Shift+Tab")
    await page.keyboard.press("Tab")
    await expect(primary).toBeFocused()
    await ticket.getByRole("button",{name:"Reject order"}).click()
    await expect(ticket.getByRole("button",{name:"Keep order"})).toBeFocused()
    await page.keyboard.press("Escape")
    await expect(ticket.getByRole("button",{name:"Reject order"})).toBeFocused()
    await ticket.getByRole("button",{name:"Cancel order"}).click()
    const reason = ticket.getByRole("textbox")
    await expect(reason).toBeFocused()
    await reason.fill("   ")
    await expect(ticket.getByRole("button",{name:"Yes, cancel order"})).toBeDisabled()
    await reason.fill("Duplicate ticket confirmed by the table")
    await ticket.getByRole("button",{name:"Keep order"}).click()
    setOffline(true)
    await page.evaluate(()=>window.dispatchEvent(new Event("online")))
    await expect(page.getByText(/last automatic refresh failed/i)).toBeVisible()
    await expect(primary).toBeVisible()
    setOffline(false)
    await page.clock.setFixedTime(new Date("2026-12-15T11:42:10Z"))
    await expect(page.getByText(/last automatic refresh failed/i)).toHaveCount(0,{timeout:14000})
    clear()
    await page.evaluate(()=>window.dispatchEvent(new Event("online")))
    await expect(ticket).toHaveCount(0)
    await expect(page.getByText("No dine-in orders match this view.")).toBeVisible()
  }
  isolated.assertIsolated()
})

test("E1 retries, filters, legacy controls and conflicting staff commands", async ({isolated}) => {
  const page = await isolated.context.newPage()
  await page.clock.install()
  const loading = Promise.withResolvers()
  const saving = Promise.withResolvers()
  let attempts = 0, reads = 0
  const ticket = {orderId:firstOrderId, tableLabel:"Terrace 5", customerName:null,customerNotes:null,
    createdAt:String(Date.now()),status:"pending",session:true,locked:false,revision:1,totalMillimes:19500,
    items:[{productName:"Shakshuka",quantity:1,options:[],lineTotalMillimes:19500}]}
  await page.route("**/api/me", r=>r.fulfill({json:{user:{name:"Staff"}}}))
  await page.route("**/api/admin/catalog", r=>r.fulfill({json:{revision:0}}))
  await page.route("**/api/admin/dine-in/orders/summary", r=>r.fulfill({json:{
    pendingCount:1,preparingCount:0,todayDoneOrderCount:3,todayTotalMillimes:24000,
    todayInKitchenTotalMillimes:0,latestPendingOrder:null,billRequests:[],
  }}))
  await page.route("**/api/admin/dine-in/orders?*",async r=>{
    reads++
    await loading.promise
    if (reads===1) return r.fulfill({status:429,headers:{"Retry-After":"15"}})
    const params = new URL(r.request().url()).searchParams
    const orders = params.get("scope")==="today" ? [] : params.get("status")==="finished"
      ? ["completed","cancelled","rejected","completed"].map((status,i)=>({
        ...ticket,status,locked:i===3,orderId:firstOrderId.slice(0,-1)+i,
      })) : [ticket]
    return r.fulfill({json:{orders,pagination:{limit:25,nextCursor:null}}})
  })
  await page.route("**/api/admin/operations",async r=>{
    attempts++
    await saving.promise
    ticket.status="confirmed"
    ticket.revision++
    return r.fulfill({status:409,json:{error:"stale_revision"}})
  })
  await page.goto("/staff/orders")
  const button = name=>page.getByRole("button",{name,exact:true})
  await expect(page.getByText("Loading dine-in orders…")).toBeVisible()
  loading.resolve()
  await expect(button("Try again")).toBeVisible()
  await expect(page.getByText(/No dine-in orders/)).toHaveCount(0)
  await button("Try again").click()
  assert.equal(reads,1)
  await page.clock.fastForward(18000)
  await expect(button("Confirm order")).toBeVisible()
  await button("Confirm order").evaluate(node=>{node.click();node.click()})
  await expect(button("Updating…")).toBeDisabled()
  saving.resolve()
  await expect(button("Start preparing")).toBeVisible()
  await expect(page.locator("[data-ticket-heading]")).toBeFocused()
  await expect(page.getByText(/The order changed/)).toBeVisible()
  assert.equal(attempts,1)
  await button("Finished").click()
  await expect(page.locator("ol > li")).toHaveCount(4)
  await expect(button("Cancel order")).toHaveCount(1)
  await expect(button("Reject order")).toHaveCount(0)
  await page.getByLabel("Date scope").selectOption("today")
  await expect(page.getByText(/No dine-in orders/)).toBeVisible()
  await button("In progress").click()
  delete ticket.session
  delete ticket.locked
  ticket.status="pending"
  await page.getByLabel("Date scope").selectOption("all")
  await expect(button("Confirm & prepare")).toHaveCount(0)
  await expect(button("Confirm order")).toHaveCount(0)
  await expect(button("Cancel order")).toHaveCount(0)
  await page.locator("summary").click()
  await expect(page.getByText(/Completed today/)).toBeVisible()
  isolated.assertIsolated()
})

async function reviewTicket(isolated, status, language = "en", width = 375, legacy = false) {
  await isolated.context.addCookies([{name:"clickmenu-admin-language", value:language, url:baseURL}])
  const page = await isolated.context.newPage()
  await page.setViewportSize({width, height:width === 375 ? 820 : 940})
  await page.clock.install({time:new Date("2026-12-15T11:42:00Z")})
  const ticket = {orderId:firstOrderId, tableLabel:"5", customerName:null, customerNotes:null,
    createdAt:String(Date.parse("2026-12-15T11:20:00Z")), status, session:true, locked:false, revision:4,
    totalMillimes:19500, items:[
      {productName:"Shakshuka",quantity:1,options:["Extra egg","Harissa"],lineTotalMillimes:12500},
      {productName:"Mint tea · شاي بالنعناع",quantity:2,options:[],lineTotalMillimes:7000},
    ]}
  if (legacy) {
    delete ticket.session
    delete ticket.locked
  }
  const orders = [ticket]
  await page.route("**/api/me", r=>r.fulfill({json:{user:{name:"Staff"}}}))
  await page.route("**/api/admin/catalog", r=>r.fulfill({json:{revision:0}}))
  await page.route("**/api/admin/dine-in/orders/summary", r=>r.fulfill({json:{
    pendingCount:orders.filter(order=>order.status==="pending").length, preparingCount:0, todayDoneOrderCount:1, todayTotalMillimes:19500,
    todayInKitchenTotalMillimes:0, latestPendingOrder:null, billRequests:[],
  }}))
  await page.route("**/api/admin/dine-in/orders?*",r=>r.fulfill({json:{
    orders:new URL(r.request().url()).searchParams.get("status")==="in_progress" && status==="completed" ? [] : orders,
    pagination:{limit:25,nextCursor:null},
  }}))
  await page.goto("/staff/orders")
  const button = name=>page.getByRole("button",{name,exact:true})
  if (status==="completed") await button(language==="ar"?"المنتهية":"Finished").click()
  const heading = page.locator("[data-ticket-heading]")
  await expect(heading).toBeVisible()
  return {page, ticket, orders, button, heading}
}

for (const [result,language,width] of [
  ["locked","en",375], ["locked","ar",375], ["locked","en",1440],
  ["removed","en",375], ["actionable","en",375],
]) test(`E1 review cancellation conflict ${result} ${language} ${width}`, async ({isolated})=>{
  const {page,ticket,orders,button,heading} = await reviewTicket(isolated,"completed",language,width)
  const arabic = language==="ar"
  const cancel = button(arabic?"إلغاء الطلب":"Cancel order")
  await page.route("**/api/admin/operations",r=>{
    assert.equal(r.request().postDataJSON().reason,"Private reason")
    if (result==="removed") orders.pop()
    ticket.locked = result==="locked"
    ticket.revision++
    return r.fulfill({status:409,json:{error:"stale_revision",detail:"Internal details"}})
  })
  await cancel.click()
  await page.getByRole("textbox").fill("Private reason")
  await button(arabic?"نعم، ألغِ الطلب":"Yes, cancel order").click()
  await expect(page.getByRole("textbox")).toHaveCount(0)
  await expect(heading).toHaveCount(result==="removed"?0:1)
  await expect(cancel).toHaveCount(result==="actionable"?1:0)
  const alert = page.getByRole("main").getByRole("alert")
  await expect(alert).toHaveCount(1,{timeout:2000})
  await expect(alert).toBeVisible()
  await expect(alert).toContainText(arabic?"تغيّر الطلب":"The order changed")
  await expect(page.locator("body")).not.toContainText(/Private reason|Internal details/)
  if (result==="locked") {
    await expect(page.locator("ol > li").getByRole("button")).toHaveCount(1)
    await expect(page.locator("ol > li").getByRole("alert")).toBeVisible()
  }
  if (result==="actionable") await page.getByLabel("Date scope").selectOption("today")
  else await button(arabic?"قيد التنفيذ":"In progress").click()
  await expect(alert).toHaveCount(0)
  isolated.assertIsolated()
})

for (const mode of ["cancel","reject","lock","elsewhere"]) test(`E1 review passive revision ${mode}`,async ({isolated})=>{
  const {page,ticket,button,heading} = await reviewTicket(isolated,mode==="reject"?"pending":"completed")
  await button(mode==="reject"?"Reject order":"Cancel order").click()
  const control = mode==="reject"?button("Keep order"):page.getByRole("textbox")
  if (mode!=="reject") await control.fill("Draft reason")
  await expect(control).toBeFocused()
  const elsewhere = button("All")
  if (mode==="elsewhere") await elsewhere.focus()
  if (mode==="lock") ticket.locked=true
  else ticket.revision++
  await page.clock.fastForward(6000)
  await expect(control).toHaveCount(0)
  await expect(mode==="elsewhere"?elsewhere:heading).toBeFocused({timeout:1500})
  isolated.assertIsolated()
})

test("E1 unbound archive detail is read-only", { tag: "@workflow" }, async ({isolated})=>{
  const {page,ticket,button,heading} = await reviewTicket(isolated,"pending","en",375,true)
  const commands = []
  await page.route(`**/api/admin/dine-in/orders/${firstOrderId}`,r=>{
    if (r.request().method()==="PATCH") {
      const {status} = r.request().postDataJSON()
      commands.push(status)
      ticket.status = status
      return r.fulfill({json:{orderId:firstOrderId,status}})
    }
    const {revision,...detail} = ticket
    assert.equal(revision,4)
    return r.fulfill({json:{...detail,subtotalMillimes:ticket.totalMillimes,
      items:ticket.items.map((item,i)=>({...item,lineNumber:i+1,
        unitPriceMillimes:item.lineTotalMillimes/item.quantity,
        options:item.options.map(name=>({id:name.replaceAll(" ","-"),name,priceAdjustmentMillimes:0})),
      })),
    }})
  })
  await heading.click()
  const drawer = page.getByRole("dialog")
  await expect(drawer).toContainText("Pending")
  await expect(drawer.getByRole("button",{name:"Confirm order",exact:true})).toHaveCount(0)
  await expect(drawer.getByRole("button",{name:"Close order details"})).toBeFocused()
  await workflowShot(page, "drawer");
  await page.keyboard.press("Escape")
  await expect(drawer).toHaveCount(0)
  await expect(heading).toBeFocused()
  await expect(button("Yes, reject")).toHaveCount(0)
  await expect(button("Reject order")).toHaveCount(0)
  assert.deepEqual(commands,[])
  isolated.assertIsolated()
})

test("E1 unrelated ticket refresh preserves a valid cancellation reason", async ({isolated})=>{
  const {page,ticket,orders,button} = await reviewTicket(isolated,"pending")
  const other = {...ticket,orderId:secondOrderId,tableLabel:"8"}
  orders.push(other)
  await button("Cancel order").click()
  const reason = page.getByRole("textbox")
  await reason.fill("Duplicate round")
  const second = page.locator(`[data-ticket-heading="${secondOrderId}"]`)
  await page.clock.fastForward(6000)
  await expect(second).toContainText("Pending")
  other.status="confirmed"
  other.revision++
  await page.clock.fastForward(6000)
  await expect(second).toContainText("Confirmed")
  await expect(reason).toHaveValue("Duplicate round")
  await expect(reason).toBeFocused()
  isolated.assertIsolated()
})

async function menuService(isolated, language = "en", width = 375, height = 820, approved = true) {
  const page = await isolated.context.newPage()
  await isolated.context.addCookies([{ name: "clickmenu-admin-language", value: language, url: baseURL }])
  await page.setViewportSize({ width, height })
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.clock.setFixedTime(new Date("2026-12-15T11:42:00Z"))
  const names = (en, fr, ar) => ({ en, fr, ar })
  const categories = [
    names("Breakfast", "Petit déjeuner", "فطور"),
    names("Drinks", "Boissons", "مشروبات"),
    names("Desserts", "Desserts", "حلويات"),
  ].map((name, i) => ({ name, id: "group-" + i }))
  const dishes = [
    ["shakshuka", 0, 10500, names("Shakshuka", "Chakchouka", "شكشوكة")],
    ["toast", 0, 12500, names("Avocado toast", "Tartine à l’avocat", "توست بالأفوكادو")],
    ["iced-latte", 1, 6800, names("Iced latte", "Latte glacé", "لاتيه مثلج")],
    ["cheesecake", 2, 9500, names("Lemon cheesecake", "Cheesecake au citron", "تشيز كيك بالليمون")],
    ["mint-tea", 1, 3500, names("Fresh mint tea", "Thé à la menthe", "شاي بالنعناع")],
    [
      "pancakes",
      0,
      15000,
      names(
        "Pancakes with seasonal fruit, pistachios and orange blossom honey",
        "Pancakes aux fruits de saison et miel de fleurs d’oranger",
        "بان كيك بالفواكه الموسمية والعسل · Pancakes",
      ),
    ],
    [null, 2, 1000000, names("Celebration cake", "Gâteau de fête", "كعكة الاحتفال")],
  ]
  const catalog = {
    revision: 7,
    settings: { name: "Café Olive", tagline: "", description: "", address: "", hours: "", publicUrl: "" },
    categories,
    items: dishes.map(([image, group, price, name], i) => ({
      id: "dish-" + i,
      category: categories[group].id,
      name,
      price,
      description: i
        ? names("", "", "")
        : names(
            "Eggs, peppers, tomatoes and fresh herbs.",
            "Œufs, poivrons, tomates et herbes fraîches.",
            "بيض وفلفل وطماطم وأعشاب طازجة.",
          ),
      image: image ? { kind: "uploaded", imageId: String(i + 1).repeat(32) } : null,
      available: i !== 2,
      tags: [],
      dietaryFlags: [],
      options: i
        ? []
        : [{ id: "egg", label: names("Extra egg", "Œuf supplémentaire", "بيضة إضافية"), price: 1500 }],
    })),
  }
  const server = { catalog, approved, writes: [], quick: [], failure: 0 }
  await page.route("**/api/me", (r) => r.fulfill({ json: { user: { name: "Staff" } } }))
  await page.route("**/api/images/*", (r) => {
    const index = Number(r.request().url().split("/").pop()[0]) - 1
    return r.fulfill({
      path: fileURLToPath(new URL("../../public/images/" + dishes[index][0] + ".jpg", import.meta.url)),
      contentType: "image/jpeg",
    })
  })
  await page.route("**/api/admin/catalog", (r) => {
    if (r.request().method() === "PUT") {
      const data = r.request().postDataJSON()
      server.writes.push(data)
      if (server.failure) return r.fulfill({ status: server.failure, json: {} })
      server.catalog = { ...structuredClone(data), revision: data.revision + 1 }
      for (const key of ["phone", "instagram", "facebook", "tiktok"])
        if (!server.catalog.settings[key]) delete server.catalog.settings[key]
      server.approved = false
    }
    return r.fulfill({ json: server.catalog })
  })
  await page.route("**/api/admin/catalog/review", (r) => {
    const { revision } = server.catalog
    if (r.request().method() === "POST") {
      assert.deepEqual(r.request().postDataJSON(), { expectedRevision: revision })
      server.approved = true
    }
    return r.fulfill({
      json: {
        revision,
        reviewedRevision: server.approved ? revision : null,
        reviewedAt: server.approved ? 1700000000000 : null,
      },
    })
  })
  await page.route("**/api/admin/operations", (r) => {
    const body = r.request().postDataJSON()
    server.quick.push(body)
    server.catalog.items.find((item) => item.id === body.product).available = body.available
    return r.fulfill({ json: { revision: String(++server.catalog.revision) } })
  })
  const button = (name) => page.getByRole("button", { name, exact: true })
  const edit = button({ en: "Edit", fr: "Modifier", ar: "تعديل" }[language])
  const toggles = page.locator("[data-product] button[aria-pressed]")
  return { page, server, edit, button, toggles }
}

test("UX03D cancel keeps the dish draft and deletion stays local", async ({ isolated }) => {
  const { page, server, button, edit } = await menuService(isolated, "en", 320, 640)
  await page.goto("/admin/menu")
  await edit.first().click()
  const name = page.getByLabel(/Dish name/)
  await name.fill("Garden eggs")
  const trigger = button("Delete dish")
  await trigger.press("Enter")
  const dialog = page.getByRole("dialog", { name: "Delete dish" })
  await expect(dialog).toContainText("Garden eggs")
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(dialog).toHaveCount(0)
  await expect(trigger).toBeFocused()
  await expect(name).toHaveValue("Garden eggs")
  await trigger.click()
  await dialog.getByRole("button", { name: "Delete dish" }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByText("Garden eggs")).toHaveCount(0)
  await expect(button("Save changes")).toBeEnabled()
  assert.equal(server.writes.length, 0)
  isolated.assertIsolated()
})

test("E2 shared draft retains multilingual edits, raw prices, options and photos", async ({ isolated }) => {
  const { page, server, button, edit } = await menuService(isolated)
  await page.goto("/admin/menu")
  const tab = (name) => page.getByRole("tab", { name, exact: true })
  const search = page.getByRole("searchbox")
  await search.fill("Shak")
  await page.getByLabel("Filter by category").selectOption("group-0")
  await edit.click()
  const price = page.locator("input[inputmode=decimal]")
  const name = page.getByLabel(/Dish name/)
  await name.fill("Shakshuka maison")
  await price.first().fill("1.2345")
  await price.last().fill("2,75")
  await button("Français").click()
  await name.fill("Chakchouka maison")
  await page
    .locator("input[type=file]")
    .setInputFiles(fileURLToPath(new URL("../../public/images/bowl.jpg", import.meta.url)))
  const preview = page.locator('img[src^="blob:"]')
  await expect(preview).toBeVisible()
  const src = await preview.getAttribute("src")
  await tab("Categories").click()
  await expect(button("Delete Breakfast")).toBeDisabled()
  await button("Move Breakfast down").press("Enter")
  await tab("Products").click()
  await expect(name).toHaveValue("Chakchouka maison")
  await expect(price.first()).toHaveValue("1.2345")
  await expect(price.last()).toHaveValue("2,75")
  await expect(preview).toHaveAttribute("src", src)
  await button("Save changes").click()
  await expect(price.first()).toHaveAttribute("aria-invalid", "true")
  await expect(price.last()).toHaveAttribute("aria-invalid", "true")
  assert.equal(server.writes.length, 0)
  await button("Remove photo").click()
  await price.first().fill("12.345")
  await price.last().fill("0")
  await button("Add extra").click()
  await price.last().fill("1.250")
  await page.getByLabel("Name · FR").last().fill("Fromage")
  await button("English").click()
  await expect(name).toHaveValue("Shakshuka maison")
  await button("Done editing").first().click()
  await expect(edit).toBeFocused()
  await expect(search).toHaveValue("Shak")
  await expect(page.getByLabel("Filter by category")).toHaveValue("group-0")
  await button("Save changes").click()
  await expect(page.locator('[data-unreviewed="8"]').filter({ hasText: "Check the saved menu prices." })).toBeVisible()
  const saved = server.writes[0]
  assert.equal(saved.items[0].image, null)
  assert.equal(saved.items[0].price, 12345)
  assert.deepEqual(
    saved.items[0].options.map((o) => o.price),
    [0, 1250],
  )
  assert.equal(saved.items[0].options[1].label.fr, "Fromage")
  assert.equal(saved.categories[1].id, saved.items[0].category)
  await edit.click()
  await expect(price.first()).toHaveValue("12.345")
  await expect(price.last()).toHaveValue("1.250")
  await button("Remove Fromage").click()
  await expect(price).toHaveCount(2)
  await page.getByRole("combobox", { name: "Category", exact: true }).selectOption("group-1")
  await button("Done editing").first().click()
  await expect(search).toBeFocused()
  await expect(page.getByText(/outside your filters/)).toBeVisible()
  isolated.assertIsolated()
})

test("E2 quick vs draft commands, failed saves, conflict and review", async ({ isolated }) => {
  const { page, server, button, toggles, edit } = await menuService(isolated)
  await page.goto("/staff/menu")
  const toggle = toggles.first()
  await expect(page.locator('[data-reviewed="7"]').filter({ hasText: "Saved menu prices checked." })).toBeVisible()
  await toggle.evaluate((node) => {
    node.click()
    node.click()
  })
  await expect(page.locator('[data-reviewed="8"]').filter({ hasText: "Saved menu prices checked." })).toBeVisible()
  assert.deepEqual(server.quick, [{ product: "dish-0", available: false, expectedRevision: "7" }])
  await edit.first().click()
  await page.getByLabel(/Dish name/).fill("Eggs with peppers")
  await button("Done editing").first().click()
  await expect(page.locator('[data-reviewed="8"]').filter({ hasText: "Saved menu prices checked." })).toHaveCount(0)
  await toggle.click()
  await expect(toggle).toHaveAttribute("aria-pressed", "true")
  assert.equal(server.quick.length, 1)
  for (const failure of [503, 409]) {
    server.failure = failure
    await button("Save changes").click()
    await expect.poll(() => server.writes.length).toBe(failure === 503 ? 1 : 2)
    await expect(page.getByText(/Your menu could not be saved/)).toBeVisible()
    await expect(page.getByText("Eggs with peppers")).toBeVisible()
  }
  await expect(button("Reload saved menu")).toBeVisible()
  server.failure = 0
  await button("Save changes").evaluate((node) => {
    node.click()
    node.click()
  })
  await expect(page.locator('[data-unreviewed="9"]').filter({ hasText: "Check the saved menu prices." })).toBeVisible()
  assert.equal(server.writes.length, 3)
  assert.equal(server.catalog.items[0].image.imageId, "1".repeat(32))
  page.once("dialog", (d) => d.accept())
  await button("I checked every TND price").click()
  await expect(page.locator('[data-reviewed="9"]').filter({ hasText: "Saved menu prices checked." })).toBeVisible()
  isolated.assertIsolated()
})

test("E2 categories deep link, keyboard order and shared draft across browser history", async ({
  isolated,
}) => {
  // Exercise the legacy deep link independently of the five primary destinations.
  await isolated.context.addCookies([{ name: "fixture-alias", value: "1", url: baseURL }])
  const { page, server, button, edit } = await menuService(isolated, "en", 1440, 940)
  await page.goto("/admin/menu")
  await edit.first().click()
  await page.getByLabel(/Dish name/).fill("Garden eggs")
  await page.locator('a[href="/admin/categories"]').first().click()
  await expect(page.getByRole("tab", { name: "Categories" })).toHaveAttribute("aria-selected", "true")
  await expect(button("Delete Breakfast")).toBeDisabled()
  await button("Add category").click()
  const region = page.getByRole("region", { name: "New category" })
  await region.getByLabel("French").fill("Saison")
  await button("Move New category up").press("Enter")
  await expect(page.locator("fieldset section strong").nth(2)).toHaveText("New category")
  await button("Delete New category").click()
  const dialog = page.getByRole("dialog", { name: "Delete New category" })
  await dialog.getByRole("button", { name: "Cancel" }).click()
  await expect(dialog).toHaveCount(0)
  await expect(region.getByLabel("French")).toHaveValue("Saison")
  await button("Delete New category").click()
  await dialog.getByRole("button", { name: "Delete New category" }).click()
  await expect(region).toHaveCount(0)
  await page.goBack()
  await expect(page.getByText("Garden eggs")).toBeVisible()
  assert.equal(server.writes.length, 0)
  isolated.assertIsolated()
})

test("E2 empty catalog and failed read are distinct, load retry and draft-only fallback", async ({
  isolated,
}) => {
  const { page, server, button, toggles, edit } = await menuService(isolated)
  const pending = Promise.withResolvers()
  await page.route(
    "**/api/admin/catalog",
    async (r) => {
      await pending.promise
      await r.fulfill({ status: 503 })
    },
    { times: 1 },
  )
  await page.goto("/admin/menu")
  await expect(page.getByText("Opening your restaurant workspace…")).toBeVisible()
  pending.resolve()
  await expect(page.getByText(/Your menu could not be loaded/)).toBeVisible()
  await expect(button("Add dish")).toHaveCount(0)
  await button("Retry loading").click()
  await edit.first().click()
  await page.getByLabel(/Dish name/).fill("Recovered dish")
  await button("Done editing").first().click()
  await toggles.first().click()
  await expect(page.getByText(/Availability stays in the draft/)).toBeVisible()
  assert.equal(server.quick.length, 0)
  server.catalog.items = []
  server.catalog.categories = []
  await page.reload()
  await expect(page.getByText(/No dishes yet/)).toBeVisible()
  await expect(button("Add dish")).toBeDisabled()
  await page.getByRole("tab", { name: "Categories" }).click()
  await button("Add category").click()
  await expect(button("Delete New category")).toBeDisabled()
  isolated.assertIsolated()
})

test("E2 limits, free prices and raw text survive validation and language changes", async ({ isolated }) => {
  const { page, server, button, edit } = await menuService(isolated, "en", 320, 720)
  await page.goto("/staff/menu")
  await button("Add dish").click()
  const price = page.locator("input[inputmode=decimal]").first()
  for (const input of ["", "1,5", "0.0001", "1000.001", "-1"]) {
    await price.fill(input)
    await price.press("Tab")
    await expect(price).toHaveAttribute("aria-invalid", "true")
    await expect(price).toHaveValue(input)
    await expect(price).toHaveAccessibleDescription(/Enter|Use/)
  }
  await price.fill("12.")
  await button("Français").click()
  await expect(price).toHaveValue("12.")
  for (const input of ["1000", "0"]) {
    await price.fill(input)
    await price.press("Tab")
    await expect(price).toHaveAttribute("aria-invalid", "false")
  }
  for (let i = 0; i < 12; i++) await button("Add extra").click()
  await expect(button("Add extra")).toBeDisabled()
  await expect(page.locator("input[inputmode=decimal]")).toHaveCount(13)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  await button("Discard dish edits").click()
  await expect(edit).toHaveCount(7)
  assert.equal(server.writes.length, 0)
  isolated.assertIsolated()
})

test("E2 near maximum mixed catalog keeps controls and category limits usable", async ({ isolated }) => {
  const { page, server, button, edit } = await menuService(isolated, "en", 375, 820)
  const { items, categories } = server.catalog
  while (items.length < 100) items.push({ ...items[5], id: "more-" + items.length, image: null })
  while (categories.length < 20) categories.push({ ...categories[0], id: "cat-" + categories.length })
  await page.goto("/staff/menu")
  await expect(edit).toHaveCount(100)
  await expect(button("Add dish")).toBeDisabled()
  await page.getByRole("searchbox").fill("honey")
  await expect(edit).toHaveCount(94)
  await page.getByRole("tab", { name: "Categories" }).click()
  await expect(button("Add category")).toBeDisabled()
  isolated.assertIsolated()
})

for (const [language, width, height] of [
  ["en", 320, 720],
  ["en", 375, 820],
  ["fr", 375, 820],
  ["ar", 375, 820],
  ["ar", 390, 844],
  ["fr", 768, 1024],
  ["en", 1024, 768],
  ["en", 1280, 860],
  ["en", 1440, 940],
])
  test(`E2 layout ${language} ${width}`, async ({ isolated }) => {
    const { page, edit, toggles } = await menuService(isolated, language, width, height)
    await page.goto("/staff/menu")
    await expect(page.locator("main details summary")).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const checkWidth = async () =>
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    const row = page.locator("[data-product]").first()
    await expect(row).toBeVisible()
    await expect(toggles.first()).toBeVisible()
    await expect(edit.first()).toBeVisible()
    await checkWidth()
    if (width === 375) {
      assert.ok((await row.boundingBox()).y <= 328)
      await expect(edit.first()).toBeInViewport()
      await expect(toggles.first()).toBeInViewport()
    }
    if (width === 320) {
      await page.evaluate(() => {
        document.documentElement.style.fontSize = "200%"
      })
      await checkWidth()
    }
    await edit.first().click()
    await expect(page.locator("[data-done]")).toBeFocused()
    await checkWidth()
    await page.getByRole("tab").nth(1).click()
    await expect(page.getByRole("tab").nth(1)).toHaveAttribute("aria-selected", "true")
    await checkWidth()
    isolated.assertIsolated()
  })

async function moveLastDish(isolated) {
  const fixture = await menuService(isolated)
  const { page, server, edit } = fixture
  server.catalog.items = server.catalog.items.slice(0, 2)
  server.catalog.categories = server.catalog.categories.slice(0, 2)
  server.catalog.items[1].category = "group-1"
  await page.goto("/staff/menu")
  await edit.first().click()
  const category = page.locator("main").getByRole("combobox")
  await category.selectOption("group-1")
  const tabs = page.getByRole("tab")
  await tabs.nth(1).click()
  return { ...fixture, tabs, category }
}

test("E2 correction protects an empty category until discard or finish", async ({ isolated }) => {
  const { page, button, tabs, server, edit, category } = await moveLastDish(isolated)
  const remove = button("Delete Breakfast")
  await expect(remove).toBeDisabled()
  await expect(remove).toHaveAccessibleDescription(/Finish editing/)
  await expect(page.getByRole("region", { name: "Breakfast" })).toContainText("0 dishes")
  await page.getByRole("region", { name: "Drinks" }).getByLabel("French").fill("Boissons maison")
  await button("Move Breakfast down").click()
  await expect(remove).toBeDisabled()
  await tabs.first().click()
  await button("Discard dish edits").click()
  await edit.first().click()
  await expect(category).toHaveValue("group-0")
  await button("Done editing").first().click()
  await button("Save changes").click()
  await expect(button("Saved")).toBeVisible()
  assert.equal(server.catalog.items[0].category, "group-0")
  assert.equal(server.catalog.categories[0].name.fr, "Boissons maison")
  await edit.first().click()
  await category.selectOption("group-1")
  await button("Done editing").first().click()
  await tabs.nth(1).click()
  await expect(remove).toBeEnabled()
  await remove.click()
  await page.getByRole("dialog").getByRole("button", { name: "Delete Breakfast" }).click()
  await button("Save changes").click()
  await expect(button("Saved")).toBeVisible()
  assert.equal(server.writes.length, 2)
  assert.deepEqual(
    server.catalog.categories.map((c) => c.id),
    ["group-1"],
  )
  assert.ok(server.catalog.items.every((p) => p.category === "group-1"))
  isolated.assertIsolated()
})

test("E2 correction reopened editor retains the reversible draft after an in-flight save", async ({
  isolated,
}) => {
  const { page, tabs, button, category, edit } = await moveLastDish(isolated)
  await tabs.first().click()
  await category.selectOption("group-0")
  await page.getByLabel(/Dish name/).fill("Brunch")
  await button("Done editing").first().click()
  const pending = Promise.withResolvers()
  await page.route(
    "**/api/admin/catalog",
    async (r) => {
      await pending.promise
      await r.fallback()
    },
    { times: 1 },
  )
  await button("Save changes").click()
  await edit.first().click()
  await category.selectOption("group-1")
  await tabs.nth(1).click()
  pending.resolve()
  await expect(page.getByText(/Your menu is saved/)).toBeVisible()
  await expect(button("Delete Breakfast")).toBeDisabled()
  await tabs.first().click()
  await button("Discard dish edits").click()
  await edit.first().click()
  await expect(category).toHaveValue("group-0")
  await expect(page.getByLabel(/Dish name/)).toHaveValue("Brunch")
  isolated.assertIsolated()
})

async function lostPhotoSave(isolated, committed) {
  const fixture = await menuService(isolated)
  const { page, server, edit } = fixture
  let uploads = 0
  await page.route("**/api/admin/images", (r) => {
    uploads++
    return r.fulfill({ status: 201, json: { imageId: "2".repeat(32) } })
  })
  await page.route("**/api/admin/catalog", (r) => {
    if (r.request().method() !== "PUT") return r.fallback()
    const body = r.request().postDataJSON()
    server.writes.push(body)
    if (committed) {
      server.catalog = { ...body, revision: body.revision + 1 }
      server.approved = false
    }
    return r.abort("failed")
  })
  await page.goto("/staff/menu")
  await edit.first().click()
  await page
    .locator("input[type=file]")
    .setInputFiles(fileURLToPath(new URL("../../public/images/bowl.jpg", import.meta.url)))
  await fixture.button("Save changes").click()
  await expect(page.locator("main").getByRole("alert")).toBeVisible()
  return { ...fixture, uploads: () => uploads }
}

for (const committed of [true, false])
  test(`E2 correction lost photo save committed=${committed}`, async ({ isolated }) => {
    const { page, button, server, toggles, uploads } = await lostPhotoSave(isolated, committed)
    await button("Discard dish edits").click()
    await expect(toggles.first()).toBeDisabled()
    await expect(page.getByText("Availability saves immediately")).toHaveCount(0)
    await expect(button("Saved")).toHaveCount(0)
    const check = button("Check save status")
    await page.route("**/api/admin/catalog", (r) => r.fulfill({ status: 503, json: {} }), { times: 1 })
    await Promise.all([
      page.waitForResponse((r) => r.url().endsWith("/api/admin/catalog") && r.status() === 503),
      check.click(),
    ])
    await expect(page.locator("main").getByRole("alert")).toContainText("Couldn’t check the saved menu")
    await expect(check).toBeEnabled()
    await expect(toggles.first()).toBeDisabled()
    assert.equal(server.quick.length, 0)
    await check.click()
    await expect(check).toHaveCount(0)
    await expect(page.getByText("Availability saves immediately")).toBeVisible()
    await expect(
      committed ? page.locator('[data-unreviewed="8"]').filter({ hasText: "Check the saved menu prices." }) : page.locator('[data-reviewed="7"]').filter({ hasText: "Saved menu prices checked." }),
    ).toBeVisible()
    await expect(page.locator("[data-product] img").first()).toHaveAttribute(
      "src",
      new RegExp((committed ? "2" : "1").repeat(32)),
    )
    await toggles.first().click()
    await expect(toggles.first()).toHaveAttribute("aria-pressed", "false")
    assert.deepEqual(server.quick, [
      { product: "dish-0", available: false, expectedRevision: committed ? "8" : "7" },
    ])
    assert.equal(uploads(), 1)
    assert.equal(server.writes.length, 1)
    isolated.assertIsolated()
  })

test("E2 correction read-only save check keeps newer edits", async ({ isolated }) => {
  const { page, button, server, uploads } = await lostPhotoSave(isolated, true)
  await page.getByLabel(/Dish name/).fill("Garden brunch")
  await page.locator("input[inputmode=decimal]").last().fill("2.1234")
  await button("Check save status").click()
  await expect(button("Check save status")).toHaveCount(0)
  await expect(page.getByLabel(/Dish name/)).toHaveValue("Garden brunch")
  await expect(page.locator("input[inputmode=decimal]").last()).toHaveValue("2.1234")
  await expect(button("Save changes")).toBeEnabled()
  assert.equal(uploads(), 1)
  assert.equal(server.writes.length, 1)
  isolated.assertIsolated()
})

const historyWidths = [
  ["en", 375, 820],
  ["fr", 375, 820],
  ["ar", 375, 820],
  ["en", 320, 720],
  ["ar", 390, 844],
  ["fr", 768, 1024],
  ["en", 1024, 768],
  ["en", 1280, 860],
  ["en", 1440, 940],
]
async function historyFixture(isolated, language = "en", width = 375, height = 820) {
  const { page } = await menuService(isolated, language, width, height)
  const tableId = firstOrderId
  const rows = [
    ["Terrace 5", "paid", "cash", 42500],
    ["Garden 2", "unpaid", null, 68000],
    ["الحديقة · Patio 8", "paid", "card", 35750],
    ["Salon 3", "zero", null, 0],
    ["Terrace 5", "paid", "card", 21900, 0],
    ["Salon 6", "paid", "other", 15125],
    ["Grande terrasse côté jardin · الشرفة المطلة على الحديقة", "paid", "cash", 123456789],
    ["Garden 2", "zero", null, 0],
    ["Terrace 5", "paid", "cash", 67500],
  ].map(([label, outcome, method, finalAmount, net], i) => {
    const closedAt = Date.parse("2026-12-15T11:40:00Z") - Math.max(0, i - 1) * 690000
    return {
      label,
      visitId: 92222229 - i + firstOrderId.slice(8),
      tableId: label === "Terrace 5" ? tableId : secondOrderId,
      closedAt,
      outcome,
      method,
      paidAt: method ? closedAt : null,
      finalAmount,
      outstanding: outcome === "unpaid" ? finalAmount : 0,
      collected: net ?? (method ? finalAmount : 0),
    }
  })
  const state = {
    rows,
    reads: [],
    details: [],
    tables: 0,
    day: "2026-12-15",
    empty: false,
    fail: 0,
    failMore: false,
    detailFailure: 0,
    delay: null,
    detailDelay: null,
  }
  await page.route("**/api/admin/tables", (r) => {
    state.tables++
    return r.fulfill({
      json: {
        tables: [
          { id: tableId, label: "Olive terrace" },
          { id: secondOrderId, label: "Courtyard" },
        ],
      },
    })
  })
  await page.route("**/api/admin/history?*", async (r) => {
    assert.equal(r.request().method(), "GET")
    const q = Object.fromEntries(new URL(r.request().url()).searchParams)
    state.reads.push(q)
    const from = q.from ?? (q.period === "yesterday" ? new Date(Date.parse(state.day)-86400000).toISOString().slice(0,10) : state.day)
    let list = rows.filter(
      (s) => (!q.tableId || s.tableId === q.tableId) && (!q.outcome || s.outcome === q.outcome),
    )
    if (state.empty) list = []
    const sessions = list.slice(q.cursor ? 8 : 0, q.cursor ? undefined : 8).map((row) => {
      const delta = Date.parse(from) - Date.parse("2026-12-15")
      return {
        ...row,
        closedAt: row.closedAt + delta,
        paidAt: row.paidAt === null ? null : row.paidAt + delta,
      }
    })
    if (state.delay) await state.delay.promise
    if (state.fail || (q.cursor && state.failMore))
      return r.fulfill({
        status: state.fail || 503,
        headers: { ...(state.fail === 429 ? { "Retry-After": "1" } : {}) },
      })
    return r.fulfill({
      json: {
        from,
        zone: state.zone,
        to: q.to ?? from,
        sessions,
        nextCursor: !q.cursor && list.length > 8 ? "abc-123_X" : null,
      },
    })
  })
  await page.route("**/api/admin/settlement?*", async (r) => {
    assert.equal(r.request().method(), "GET")
    const q = Object.fromEntries(new URL(r.request().url()).searchParams)
    assert.deepEqual(Object.keys(q).sort(), ["page", "visitId"])
    assert.equal(r.request().headers()["x-settlement-scope"], undefined)
    state.details.push(q)
    const row = rows.find((s) => s.visitId === q.visitId)
    if (state.detailDelay) await state.detailDelay.promise
    if (state.detailFailure) return r.fulfill({ status: state.detailFailure })
    const count = row === rows[0] ? 11 : 3
    const rounds = Array.from({ length: count }, (_, i) => {
      const status = i === 0 ? "completed" : i % 2 ? "cancelled" : "rejected"
      const quantity = i || row.finalAmount % 2 ? 1 : 2
      const unit = i ? 3500 : row.finalAmount / quantity
      return {
        number: i + 1,
        status,
        total: unit * quantity,
        time: row.closedAt - 1800000 + i * 120000,
        items: [
          {
            name: i
              ? i % 2
                ? "Thé à la menthe"
                : "Citronnade · ليموناضة"
              : unit
                ? "Couscous de poisson aux légumes de saison · كسكسي بالحوت"
                : "Eau fraîche",
            quantity,
            unit,
            total: unit * quantity,
            options: !i && unit ? [{ name: "Harissa maison", price: 1250 }] : [],
          },
        ],
      }
    }).slice(Number(q.page) * 10, Number(q.page) * 10 + 10)
    return r.fulfill({
      json: {
        ...row,
        page: Number(q.page),
        count,
        rounds,
        reason:
          row.outcome === "unpaid"
            ? "Party left before payment. The shift lead checked the terrace and confirmed the outstanding bill."
            : null,
      },
    })
  })
  return {
    page,
    state,
    records: page.locator("[data-visit]"),
    sheet: page.locator('[data-slot="sheet-content"]'),
    button: (name) => page.getByRole("button", { name, exact: true }),
  }
}

for (const [language, width, height] of historyWidths)
  test(`E3 history and receipt geometry ${language} ${width}`, language === "ar" && width === 375 ? { tag: "@workflow" } : {}, async ({ isolated }) => {
    const { page, state, records, sheet } = await historyFixture(isolated, language, width, height)
    await page.goto("/staff/history")
    await expect(records).toHaveCount(8)
    assert.equal(state.details.length, 0)
    assert.equal(state.tables, 1)
    await page.evaluate(() => document.fonts.ready)
    if (width === 375) assert.ok((await records.first().boundingBox()).y <= height * 0.4)
    if (width === 320) await page.evaluate(() => (document.documentElement.style.fontSize = "200%"))
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0)
    const large = records.nth(6)
    await large.focus()
    await page.keyboard.press("Enter")
    await expect(sheet.getByText(/Harissa maison/)).toBeVisible()
    await expect(sheet).toHaveAttribute("dir", language === "ar" ? "rtl" : "ltr")
    await workflowShot(page, "receipt");
    assert.ok(
      await sheet.evaluate((el) =>
        [el, ...el.querySelectorAll("div")].every((d) => d.scrollWidth <= d.clientWidth + 1),
      ),
    )
    const focused = () => sheet.evaluate((el) => el.contains(document.activeElement))
    await expect.poll(focused).toBe(true)
    await page.keyboard.press("Tab")
    await expect.poll(focused).toBe(true)
    assert.ok(await sheet.evaluate((el) => el.contains(document.activeElement)))
    await page.keyboard.press("Escape")
    await expect(large).toBeFocused()
    isolated.assertIsolated()
  })

test("E3 historical snapshots, exclusions, private reason, reversal and detail retry", async ({
  isolated,
}) => {
  const { page, state, records, sheet, button } = await historyFixture(isolated)
  await page.goto("/staff/history")
  await expect(records).toHaveCount(8)
  await expect(page.getByText(/Party left/)).toHaveCount(0)
  for (const [i, method, amount] of [
    [0, "Cash", "42.500"],
    [1, "Left unpaid", /Final amount\s*68 TND/],
    [2, "Card", "35.750"],
    [3, "Zero balance", /(?<![\d.])0 TND/],
    [4, "Card", "21.900"],
    [5, "Other", "15.125"],
  ]) {
    await records.nth(i).click()
    await expect(sheet.getByText("Round 1", { exact: false }).first()).toBeVisible()
    assert.equal(state.details.at(-1).visitId, state.rows[i].visitId)
    await expect(sheet).toContainText(method)
    await expect(sheet).toContainText(amount)
    await expect(sheet).toContainText("Cancelled")
    await expect(sheet).toContainText("Rejected")
    await expect(sheet.getByText("Excluded from the bill")).toHaveCount(i === 0 ? 9 : 2)
    await expect(sheet.locator("button")).toHaveCount(i === 0 ? 3 : 1)
    if (i === 1 || i === 3) await expect(sheet).not.toContainText("Paid at")
    else await expect(sheet).toContainText("Paid at")
    if (i === 1 || i === 4) await expect(sheet).toContainText(/Net collected\s*0 TND/)
    if (i === 1) {
      await expect(sheet).toContainText(/Outstanding\s*68 TND/)
      await expect(sheet).toContainText("Party left")
      assert.ok(
        !(await page.evaluate(() =>
          [location.href, JSON.stringify(localStorage), JSON.stringify(sessionStorage)]
            .join("")
            .includes("Party left"),
        )),
      )
    }
    if (i === 0) {
      await expect(sheet).toContainText("Couscous de poisson")
      await expect(sheet).toContainText("1.250")
      await expect(sheet).toContainText("21.250")
      state.detailFailure = 503
      await button("Next").click()
      await expect(sheet.getByRole("alert")).toBeVisible()
      await expect(sheet).toContainText("42.500")
      state.detailFailure = 0
      await button("Try again").click()
      await expect(sheet).toContainText("Round 11")
      await expect(sheet).toContainText("42.500")
      await expect(button("Next")).toBeDisabled()
      await button("Previous").click()
      await expect(sheet).toContainText("Couscous")
    }
    await page.keyboard.press("Escape")
    await expect(sheet).toHaveCount(0)
  }
  assert.equal(state.reads.length, 1)
  isolated.assertIsolated()
})

test("E3 scope-bound pagination, retry and inclusive filters preserve snapshots", async ({ isolated }) => {
  const { page, state, records, button } = await historyFixture(isolated)
  await page.goto("/staff/history")
  await expect(records).toHaveCount(8)
  state.failMore = true
  await button("Load more").evaluate((b) => {
    b.click()
    b.click()
  })
  await expect(page.getByRole("alert").filter({ hasText: /Earlier records/ })).toBeVisible()
  await expect(records).toHaveCount(8)
  assert.equal(state.reads.length, 2)
  assert.equal(state.reads[1].cursor, "abc-123_X")
  state.failMore = false
  await button("Try again").click()
  await expect(records).toHaveCount(9)
  assert.deepEqual(state.reads[1], state.reads[2])
  assert.deepEqual(
    await records.evaluateAll((rows) => rows.map((r) => r.dataset.visit)),
    state.rows.map((r) => r.visitId),
  )
  await button("Date range").click()
  await page.getByLabel("From", { exact: true }).fill("2026-12-16")
  await page.getByLabel("To", { exact: true }).fill("2026-12-15")
  await button("Apply dates").click()
  await expect(page.getByText(/chronological/)).toBeVisible()
  assert.equal(state.reads.length, 3)
  await page.getByLabel("From", { exact: true }).fill("2026-12-01")
  await button("Apply dates").click()
  await expect(records).toHaveCount(8)
  await button("Filters").click()
  await page.getByLabel("Table", { exact: true }).selectOption(firstOrderId)
  await page.getByLabel("Outcome", { exact: true }).selectOption("paid")
  await button("Filters").click()
  await expect(records).toHaveCount(3)
  await expect(records.first()).toContainText("Terrace 5")
  await expect(page.getByText("Olive terrace", { exact: true }).filter({ visible: true })).toHaveCount(1)
  assert.deepEqual(state.reads.at(-1), {
    tableId: firstOrderId,
    outcome: "paid",
    from: "2026-12-01",
    to: "2026-12-15",
  })
  await button("Clear filters").click()
  await expect(records).toHaveCount(8)
  assert.deepEqual(state.reads.at(-1), { period: "today" })
  isolated.assertIsolated()
})

test("E3 delayed reads cannot mix filters or replace a different visit", async ({ isolated }) => {
  const { page, state, records, sheet, button } = await historyFixture(isolated)
  const slow = Promise.withResolvers()
  state.delay = slow
  await page.goto("/staff/history")
  await expect.poll(() => state.reads.length).toBe(1)
  await expect(page.getByText("Loading records…")).toBeVisible()
  state.delay = null
  await button("Yesterday").click()
  await expect(records.first()).toContainText("Dec 14")
  slow.resolve()
  const delayed = Promise.withResolvers()
  state.detailDelay = delayed
  await records.first().click()
  await expect.poll(() => state.details.length).toBe(1)
  await page.keyboard.press("Escape")
  state.detailDelay = null
  await records.nth(1).click()
  await expect(sheet).toContainText("Party left")
  delayed.resolve()
  await expect(sheet).not.toContainText("Terrace 5")
  await page.keyboard.press("Escape")
  await expect(records.first()).toContainText("Dec 14")
  isolated.assertIsolated()
})

for (const period of ["today","yesterday"]) test("M04 midnight "+period, async ({isolated}) => {
  const { page,state,records,button } = await historyFixture(isolated)
  state.zone = "America/New_York"
  state.day = "2027-03-14"
  await page.clock.setFixedTime(new Date("2027-03-15T03:59:59Z"))
  const slow = Promise.withResolvers()
  if (period==="today") state.delay=slow
  await page.goto("/staff/history")
  if (period==="yesterday") {
    await expect(records).toHaveCount(8)
    state.delay=slow
    await button("Yesterday").click()
  }
  await expect.poll(()=>state.reads.at(-1)?.period).toBe(period)
  const count = state.reads.length
  await page.clock.setFixedTime(new Date("2027-03-15T04:00:01Z"))
  state.day="2027-03-15"
  state.delay=null
  slow.resolve()
  await expect(records.first()).toContainText(period==="today"?"Mar 15":"Mar 14")
  await page.evaluate(()=>{
    for(const event of ["focus","pageshow","focus"]) window.dispatchEvent(new Event(event))
    document.dispatchEvent(new Event("visibilitychange"))
  })
  assert.equal(state.reads.length,count+1)
  isolated.assertIsolated()
})

test("M04 midnight failure, retry and custom range", async ({isolated})=>{
  const {page,state,records,button}=await historyFixture(isolated)
  await page.goto("/staff/history")
  await expect(records).toHaveCount(8)
  state.day="2026-12-16"
  state.fail=503
  await page.clock.setFixedTime(new Date("2026-12-15T23:00:01Z"))
  await page.evaluate(()=>window.dispatchEvent(new Event("pageshow")))
  await expect(button("Try again")).toBeVisible()
  await expect(records).toHaveCount(0)
  state.fail=0
  await button("Try again").click()
  await expect(records.first()).toContainText("Dec 16")
  await button("Date range").click()
  for(const label of ["From","To"]) await page.getByLabel(label,{exact:true}).fill("2026-12-10")
  await button("Apply dates").click()
  await expect(records.first()).toContainText("Dec 10")
  await page.clock.setFixedTime(new Date("2026-12-16T23:00:01Z"))
  await page.evaluate(()=>window.dispatchEvent(new Event("focus")))
  await expect(records.first()).toContainText("Dec 10")
  assert.equal(state.reads.length,4)
  isolated.assertIsolated()
})

test("E3 Tunis rollover in a Pacific browser retains outcome and resets cursor", async ({ isolated }) => {
  const { page, state, records, button } = await historyFixture(isolated)
  const client = await isolated.context.newCDPSession(page)
  await client.send("Emulation.setTimezoneOverride", { timezoneId: "America/Los_Angeles" })
  await page.goto("/staff/history")
  await expect(records.first()).toContainText("12:40")
  await button("Filters").click()
  await page.getByLabel("Outcome", { exact: true }).selectOption("zero")
  await expect(records).toHaveCount(2)
  state.day = "2026-12-16"
  await page.clock.setFixedTime(new Date("2026-12-15T23:00:00Z"))
  await page.evaluate(() => window.dispatchEvent(new Event("pageshow")))
  await expect(records.first()).toContainText("Dec 16")
  assert.deepEqual(state.reads.at(-1), { period: "today", outcome: "zero" })
  isolated.assertIsolated()
})

test("E3 unavailable records, cooldown and empty results are distinct", async ({ isolated }) => {
  const { page, state, records, sheet, button } = await historyFixture(isolated)
  state.fail = 429
  await page.goto("/staff/history")
  await expect(button("Try again")).toBeDisabled()
  await page.clock.setFixedTime(new Date("2026-12-15T11:42:02Z"))
  state.fail = 0
  state.empty = true
  await button("Try again").click()
  await expect(page.getByText("No sessions closed today.")).toBeVisible()
  state.empty = false
  await button("Refresh history").click()
  state.detailFailure = 404
  await records.first().click()
  await expect(sheet).toContainText("This session is unavailable.")
  await expect(sheet.getByText(/Couscous/)).toHaveCount(0)
  isolated.assertIsolated()
})

test("E3 protected sources remain separate", async ({ isolated }) => {
  const { page, state, records } = await historyFixture(isolated)
  await page.route("**/api/admin/dine-in/orders?*", (r) =>
    r.fulfill({
      json: {
        orders: [],
        pagination: { limit: Number(new URL(r.request().url()).searchParams.get("limit")), nextCursor: null },
      },
    }),
  )
  await page.goto("/staff/history")
  await expect(records).toHaveCount(8)
  const source = page.getByLabel("Record source")
  assert.deepEqual(await source.locator("option").evaluateAll(options => options.map(o => o.value)), ["sessions", "tickets"])
  await expect(source).toHaveValue("sessions")
  await source.selectOption("tickets")
  await expect(page.getByText("No order matches this filter.")).toBeVisible()
  await expect(records).toHaveCount(0)
  assert.equal(state.reads.length, 1)
  // An obsolete selection must default to the authenticated landing view.
  await source.evaluate(select => {
    select.value = "legacy"
    select.dispatchEvent(new Event("change", { bubbles: true }))
  })
  await expect(source).toHaveValue("sessions")
  await expect(records).toHaveCount(8)
  await expect(page.getByText("No order matches this filter.")).toHaveCount(0)
  isolated.assertIsolated()
})

for (const status of [401, 403])
  test(`E3 clear protected history after ${status}`, async ({ isolated }) => {
    const { page, state, records, sheet, button } = await historyFixture(isolated)
    await page.goto("/staff/history")
    await expect(records).toHaveCount(8)
    await page.route("**/api/me", (r) => r.fulfill({ json: { user: null } }))
    if (status === 401) {
      state.detailFailure = status
      await records.first().click()
    } else {
      state.fail = status
      await button("Load more").click()
    }
    await expect(page).toHaveURL(/\/admin\/login/)
    await expect(records).toHaveCount(0)
  await expect(sheet).toHaveCount(0)
  isolated.assertIsolated()
})

for (const language of ["en", "fr", "ar"]) {
  test("H2B Orders shows one read-only archive in " + language, async ({ isolated }) => {
    const { page } = await serviceQueue(isolated, language, 375, 820)
    await page.getByRole("tab").last().click()
    const panel = page.getByRole("tabpanel")
    const search = panel.getByRole("searchbox")
    await expect(search).toBeVisible()
    const [name, hint] = {
      fr: ["Rechercher par nom, table ou référence", "Nom, table ou référence"],
      en: ["Search by name, table, or reference", "Name, table, or reference"],
      ar: ["ابحث بالاسم أو الطاولة أو المرجع", "ابحث بالاسم أو الطاولة أو المرجع"],
    }[language]
    await expect(search).toHaveAccessibleName(name)
    await expect(search).toHaveAttribute("placeholder", hint)
    await page.setViewportSize({ width: 320, height: 820 })
    assert.ok(await search.evaluate(input => {
      const style = getComputedStyle(input)
      const ctx = document.createElement("canvas").getContext("2d")
      ctx.font = style.font
      return ctx.measureText(input.placeholder).width <=
        input.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
    }))
    await page.setViewportSize({ width: 375, height: 820 })
    await expect(panel.locator("ol > li")).toHaveCount(6)
    await expect(panel.locator("section")).toHaveCount(1)
    await expect(panel.locator("li button, li a")).toHaveCount(0)
    await expect(panel.locator("ol")).toHaveCSS("direction", language === "ar" ? "rtl" : "ltr")
    await page.getByRole("tab").first().click()
    await expect(page.getByRole("tabpanel").getByRole("searchbox")).toHaveCount(0)
    isolated.assertIsolated()
  })
}

for (const [workspace, language, width, height] of [
  ["History", "en", 375, 820], ["History", "ar", 375, 820], ["Orders", "en", 1440, 940],
]) {
  test("H2B pagination follows the latest search in " + workspace + " " + language, async ({ isolated }) => {
    const history = workspace === "History"
    const { page } = await (history ? historyFixture : serviceQueue)(isolated, language, width, height)
    const reads = []
    const obsolete = Promise.withResolvers()
    const current = Promise.withResolvers()
    const ticket = (orderId, productName) => ({
      orderId, tableLabel: "Garden", customerName: null, customerNotes: null,
      createdAt: "1797334800000", status: "completed", revision: 1, totalMillimes: 4200,
      items: [{ productName, quantity: 1, options: [], lineTotalMillimes: 4200 }],
    })
    await page.route("**/api/admin/dine-in/orders?*", route => {
      const { search, searchParams } = new URL(route.request().url())
      if (!history && searchParams.get("limit") !== "25") return route.fallback()
      reads.push(search)
      const filtered = searchParams.has("q")
      if (searchParams.has("cursor")) {
        if (!filtered) return obsolete.resolve(route)
        if (reads.length === 4) return current.resolve(route)
      }
      const last = searchParams.has("cursor")
      const item = last ? ticket(secondOrderId, "Mint tea") : ticket(firstOrderId, filtered ? "Brik" : "Toast")
      return route.fulfill({ json: {
        orders: [item], pagination: { limit: 25, nextCursor: last ? null : filtered ? "new" : "old" },
      } })
    })
    if (history) {
      await page.goto("/staff/history")
      await page.locator("select:has(option[value=tickets])").selectOption("tickets")
    } else {
      await page.getByRole("tab").last().click()
    }
    const more = page.getByRole("button", { name: /^(Load more|تحميل المزيد)$/ })
    const busy = page.getByRole("button", { name: /^(Loading more|جارٍ تحميل المزيد)/ })
    await more.click()
    const old = await obsolete.promise
    await page.getByRole("searchbox").fill("Garden")
    await expect(page.getByText(/Brik/)).toBeVisible()
    await expect(page.getByText(/Toast/)).toHaveCount(0)
    await expect(more).toBeEnabled()
    await more.click()
    const active = await current.promise
    await expect(busy).toBeDisabled()
    const staleFinished = page.waitForEvent("requestfinished", request => request === old.request())
    await old.fulfill({ status: 503, json: {} })
    await staleFinished
    await expect(busy).toBeDisabled()
    await expect(page.getByRole("alert").filter({ has: page.getByRole("button") })).toHaveCount(0)
    await active.fulfill({ status: 503, json: {} })
    const retry = page.getByRole("alert").getByRole("button")
    await expect(retry).toBeEnabled()
    await expect(page.getByText(/Brik/)).toBeVisible()
    await retry.click()
    await expect(page.getByText(/Mint tea/)).toBeVisible()
    await expect(page.getByText(/Brik/)).toBeVisible()
    await expect(more).toHaveCount(0)
    assert.deepEqual(reads, [
      "?limit=25", "?limit=25&cursor=old", "?limit=25&q=Garden",
      "?limit=25&q=Garden&cursor=new", "?limit=25&q=Garden&cursor=new",
    ])
    isolated.assertIsolated()
  })
}

test("Archive search keeps its French name, clears empty results and recovers in History", async ({ isolated }) => {
  const { page } = await historyFixture(isolated, "fr", 320, 720)
  let failed = false
  await page.route("**/api/admin/dine-in/orders?*", route => {
    const query = new URL(route.request().url()).searchParams.get("q")
    if (query === "Jardin" && !failed) {
      failed = true
      return route.fulfill({ status: 503, json: {} })
    }
    const order = {
      orderId: firstOrderId, tableLabel: "Jardin", customerName: null, customerNotes: null,
      createdAt: "1797334800000", status: "completed", revision: 1, totalMillimes: 4200,
      items: [{ productName: "Brik", quantity: 1, options: [], lineTotalMillimes: 4200 }],
    }
    return route.fulfill({ json: {
      orders: query === "Absent" ? [] : [order], pagination: { limit: 25, nextCursor: null },
    } })
  })
  await page.goto("/staff/history")
  await page.locator("select:has(option[value=tickets])").selectOption("tickets")
  const search = page.getByRole("searchbox", { name: "Rechercher par nom, table ou référence", exact: true })
  await expect(search).toHaveAttribute("placeholder", "Nom, table ou référence")
  await expect(page.getByText(/Brik/)).toBeVisible()
  await search.focus()
  await page.keyboard.press("Tab")
  await page.keyboard.press("Shift+Tab")
  await expect(search).toBeFocused()
  await search.fill("Absent")
  await expect(page.getByText("Aucune commande ne correspond à ce filtre.")).toBeVisible()
  await page.getByRole("button", { name: "Effacer les filtres" }).press("Enter")
  await expect(search).toHaveValue("")
  await expect(page.getByText(/Brik/)).toBeVisible()
  await search.fill("Jardin")
  await page.getByRole("alert").getByRole("button").click()
  await expect(page.getByRole("alert").getByRole("button")).toHaveCount(0)
  await expect(page.getByText(/Brik/)).toBeVisible()
  await expect(search).toHaveValue("Jardin")
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
  isolated.assertIsolated()
})

test("H2B History archive retries, reflows and clears protected results on expiry", async ({ isolated }) => {
  const { page, records } = await historyFixture(isolated, "en", 320, 720)
  const reads = []
  await page.route("**/api/admin/dine-in/orders?*", r => {
    assert.equal(r.request().method(), "GET")
    reads.push(new URL(r.request().url()).search)
    if (reads.length === 1) return r.fulfill({ status: 503, json: {} })
    if (reads.length > 2) return r.fulfill({ status: 401, json: {} })
    return r.fulfill({ json: {
      orders: [{
        orderId: firstOrderId, tableLabel: "Grande terrasse côté jardin · الشرفة المطلة على الحديقة",
        customerName: null, customerNotes: null, createdAt: "1797334800000", status: "completed",
        revision: 1, totalMillimes: 12500,
        items: [{ productName: "Shakshuka", quantity: 1, options: [], lineTotalMillimes: 12500 }],
      }],
      pagination: { limit: 25, nextCursor: "next" },
    } })
  })
  await page.goto("/staff/history")
  await expect(records).toHaveCount(8)
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%" })
  await page.getByLabel("Record source").selectOption("tickets")
  await page.getByRole("button", { name: "Try again" }).click()
  await expect(page.getByText(/Shakshuka/)).toBeVisible()
  assert.deepEqual(reads, ["?limit=25", "?limit=25"])
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
  await page.route("**/api/me", r => r.fulfill({ json: { user: null } }))
  await page.getByRole("button", { name: "Load more" }).click()
  await expect(page).toHaveURL(/\/admin\/login/)
  await expect(page.getByText(/Shakshuka/)).toHaveCount(0)
  assert.equal(reads.at(-1), "?limit=25&cursor=next")
  isolated.assertIsolated()
})

test("E3 Tickets sends calendar dates unchanged and displays Tunis creation time", async ({ isolated }) => {
  const { page, records } = await historyFixture(isolated)
  const client = await isolated.context.newCDPSession(page)
  await client.send("Emulation.setTimezoneOverride", { timezoneId: "America/Los_Angeles" })
  const reads = []
  await page.route("**/api/admin/dine-in/orders?*", (route) => {
    assert.equal(route.request().method(), "GET")
    const params = Object.fromEntries(new URL(route.request().url()).searchParams)
    reads.push(params)
    const ticket = {
      orderId: firstOrderId,
      tableLabel: "Terrace 5",
      customerName: null,
      customerNotes: null,
      createdAt: String(Date.parse("2026-12-14T23:30:00Z")),
      status: "completed",
      session: true,
      locked: true,
      revision: 4,
      totalMillimes: 12500,
      items: [{ productName: "Shakshuka", quantity: 1, options: ["Extra egg"], lineTotalMillimes: 12500 }],
    }
    const earlier = {
      ...ticket,
      orderId: secondOrderId,
      tableLabel: "Garden 2",
      createdAt: String(Date.parse("2026-12-14T11:30:00Z")),
    }
    const orders = !params.to ? [] : params.from ? [ticket] : [ticket, earlier]
    return route.fulfill({ json: { orders, pagination: { limit: 25, nextCursor: null } } })
  })
  await page.goto("/staff/history")
  await expect(records).toHaveCount(8)
  await page.getByLabel("Record source").selectOption("tickets")
  await expect(page.getByText("No order matches this filter.")).toBeVisible()
  await page.getByLabel("To", { exact: true }).fill("2026-12-15")
  await expect(page.locator("main time")).toHaveCount(2)
  assert.deepEqual(reads.at(-1), { limit: "25", to: "2026-12-15" })
  await expect(page.locator("main time").first()).toContainText(/15.*(?:00|12):30/)
  await expect(page.getByText("Garden 2", { exact: false })).toBeVisible()
  await page.getByLabel("From", { exact: true }).fill("2026-12-15")
  await expect(page.locator("main time")).toHaveCount(1)
  assert.deepEqual(reads.at(-1), { limit: "25", from: "2026-12-15", to: "2026-12-15" })
  await expect(page.getByText(/Shakshuka/)).toBeVisible()
  await expect(page.getByText(/Garden 2/)).toHaveCount(0)
  isolated.assertIsolated()
})

const collectionNotes = {
  en: "Net collection differs from the final amount.",
  fr: "Le montant net encaissé diffère du montant final.",
  ar: "يختلف صافي المقبوض عن المبلغ النهائي.",
}
for (const [language, width] of [
  ["en", 320],
  ["en", 375],
  ["fr", 375],
  ["ar", 375],
  ["en", 1440],
]) {
  test(`E3 only a paid collection difference gets a note in ${language} at ${width}`, async ({
    isolated,
  }) => {
    const { page, records, sheet } = await historyFixture(
      isolated,
      language,
      width,
      width === 1440 ? 940 : 820,
    )
    await page.goto("/staff/history")
    await expect(records).toHaveCount(8)
    const note = collectionNotes[language]
    await expect(page.getByText(note, { exact: true })).toHaveCount(1)
    await expect(records.nth(4)).toContainText(note)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0)
    await records.nth(4).click()
    await expect(sheet.getByText(/Harissa maison/)).toBeVisible()
    await expect(sheet.getByText(note)).toBeVisible()
    await expect(sheet).toContainText(/21[.,]900/)
    await expect(sheet.locator(".money").filter({ hasText: /^0 TND$/ })).toHaveCount(2)
    assert.ok(await sheet.evaluate((el) => el.scrollWidth <= el.clientWidth))
    await page.keyboard.press("Escape")
    await expect(sheet).toHaveCount(0)
    if (width === 375 && language === "en") {
      for (const index of [0, 1, 3, 6]) {
        await records.nth(index).click()
        await expect(sheet.getByText(/Harissa maison|Eau fraîche/).first()).toBeVisible()
        await expect(sheet.getByText(note)).toHaveCount(0)
        await page.keyboard.press("Escape")
        await expect(sheet).toHaveCount(0)
      }
    }
    isolated.assertIsolated()
  })
}

const settingsSizes = [
  ["en", 375, 820],
  ["fr", 375, 820],
  ["ar", 375, 820],
  ["en", 320, 720],
  ["ar", 390, 844],
  ["fr", 768, 1024],
  ["en", 1024, 768],
  ["en", 1280, 860],
  ["en", 1440, 940],
]
async function settingsFixture(isolated, language = "en", width = 375, height = 820) {
  const fixture = await menuService(isolated, language, width, height)
  const { page, server } = fixture
  Object.assign(server.catalog.settings, {
    tagline: "Cuisine de saison",
    description: "Cuisine tunisienne, pain maison et produits du marché.",
    address: "12 rue des Oliviers, Tunis",
    hours: "08:00 – 22:00",
    publicUrl: "https://cafe.example.org",
  })

  const gate = { revision: "4", savedEnabled: true, posts: [], reads: 0, error: 0 }
  await page.route("**/api/admin/settings/ordering", async (r) => {
    const request = r.request()
    if (request.method() === "GET") {
      gate.reads++
      if (gate.error) return r.fulfill({ status: gate.error, json: {} })
      const { revision, savedEnabled } = gate
      return r.fulfill({
        json: {
          revision,
          savedEnabled,
          effectiveEnabled: savedEnabled,
        },
      })
    }
    const body = request.postDataJSON()
    gate.posts.push({ key: request.headers()["idempotency-key"], body })
    if (gate.respond) return gate.respond(r)
    if (body.expectedRevision !== gate.revision)
      return r.fulfill({ status: 409, json: { error: "stale_revision" } })
    gate.savedEnabled = body.enabled
    gate.revision = String(Number(gate.revision) + 1)
    return r.fulfill({ json: { resourceId: "1", status: 200, revision: gate.revision } })
  })
  const action = page.locator("[data-ordering-action]")
  const dialog = page.getByRole("dialog")
  const confirm = async () => {
    await action.click()
    await dialog.getByRole("button").last().click()
  }
  return {
    ...fixture,
    gate,
    action,
    dialog,
    confirm,
    status: page.locator("[data-ordering-status]"),
    publish: page.locator("[data-publication]"),
  }
}

for (const [lang, w, h] of settingsSizes)
  test("E4 responsive ordering " + lang + w, async ({ isolated }) => {
    const { page, action, dialog, gate } = await settingsFixture(isolated, lang, w, h)
    await page.goto("/staff/restaurant")
    await expect(action).toBeEnabled()
    await expect(page.locator("#profile-name")).toHaveValue("Café Olive")
    await expect(page.locator('main a[href="/menu"]')).toHaveAttribute("target", "_blank")
    const position = async (target) => (await target.boundingBox()).y
    const state = page.locator("[data-ordering-status]")
    if (w === 375) {
      assert.ok((await position(action)) < h * 0.4)
      await expect(state).toBeInViewport()
      await expect(page.locator('section[aria-labelledby="ordering"] span').first()).toBeInViewport()
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await action.focus()
    await page.keyboard.press("Enter")
    await expect(dialog.getByRole("button").first()).toBeFocused()
    await page.keyboard.press("Escape")
    await expect(action).toBeFocused()
    if (w === 320) {
      await page.addStyleTag({ content: "html{font-size:200%}" })
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      await action.click()
      await expect(dialog.getByRole("button").last()).toBeInViewport()
    }
    assert.equal(gate.posts.length, 0)
    isolated.assertIsolated()
  })
test("E4 confirmation freezes intent, keeps draft independent and reads after the receipt", async ({
  isolated,
}) => {
  const { page, server, gate, action, dialog, status, confirm, publish } = await settingsFixture(isolated)
  await page.goto("/staff/restaurant")
  await expect(status).toHaveText("New orders enabled")
  const name = page.locator("#profile-name")
  await name.fill("Café Olive · Jardin")
  const release = Promise.withResolvers()
  gate.respond = async (r) => {
    await release.promise
    gate.savedEnabled = false
    gate.revision = "5"
    return r.fulfill({ json: { resourceId: "1", status: 200, revision: "5" } })
  }
  await action.click()
  await dialog
    .getByRole("button")
    .last()
    .evaluate((el) => {
      el.click()
      el.click()
    })
  await expect(action).toBeDisabled()
  await expect(status).toHaveText("New orders enabled")
  release.resolve()
  await expect(status).toHaveText("New orders paused")
  await expect(page.getByText("Ordering preference saved and checked.")).toBeVisible()
  assert.equal(gate.posts.length, 1)
  assert.ok(gate.posts[0].key)
  assert.deepEqual(gate.posts[0].body, { enabled: false, expectedRevision: "4" })
  assert.equal(server.writes.length, 0)
  gate.respond = null
  await confirm()
  await expect(status).toHaveText("New orders enabled")
  await expect(name).toHaveValue("Café Olive · Jardin")
  await publish.click()
  await expect(status).toHaveText("Price review required")
  assert.equal(gate.posts.length, 2)
  assert.notEqual(gate.posts[0].key, gate.posts[1].key)
  assert.equal(server.writes[0].settings.name, "Café Olive · Jardin")
  await expect(page.locator("main a[href='/admin/menu']")).toBeVisible()
  await page.evaluate(() => scrollTo(0, 0))
  isolated.assertIsolated()
})
for (const mode of [
  "first enable",
  "saved pause",
  "failure",
  "conflict",
  "uncertain",
  "lost",
  "limit",
  "bad",
])
  test("E4 preference " + mode, async ({ isolated }) => {
    const { page, gate, action, status, confirm, button } = await settingsFixture(isolated)
    if (mode === "first enable") Object.assign(gate, { revision: "0", savedEnabled: false })
    if (mode === "failure") gate.error = 503
    await page.goto("/staff/restaurant")
    await expect(page.locator("#profile-name")).toBeVisible()
    if (mode === "failure") {
      await expect(status).toHaveText("Ordering status unavailable")
      await expect(action).toHaveCount(0)
      gate.error = 0
      await button("Check ordering status").click()
      await expect(action).toBeEnabled()
      assert.equal(gate.posts.length, 0)
    } else {
      await expect(action).toBeEnabled()
      if (mode === "first enable" || mode === "saved pause") {
        const enabling = mode === "first enable"
        await expect(action).toHaveText(enabling ? "Enable new orders" : "Pause new orders")
        await confirm()
        const result = enabling ? "New orders enabled" : "New orders paused"
        await expect(status).toHaveText(result)
        assert.deepEqual(gate.posts[0].body, { enabled: enabling, expectedRevision: enabling ? "0" : "4" })
        await page.reload()
        await expect(status).toHaveText(result)
        await expect(action).toHaveText(enabling ? "Pause new orders" : "Enable new orders")
      } else if (mode === "conflict") {
        await action.click()
        Object.assign(gate, { savedEnabled: false, revision: "5" })
        await page.getByRole("dialog").getByRole("button").last().click()
        await expect(status).toHaveText("New orders paused")
        await expect(page.getByText(/Ordering changed elsewhere/)).toBeVisible()
        await action.click()
        Object.assign(gate, { savedEnabled: true, revision: "6" })
        await page.evaluate(() => window.dispatchEvent(new Event("online")))
        await expect(page.getByRole("dialog")).toHaveCount(0, { timeout: 9000 })
        await expect(status).toHaveText("New orders enabled")
      } else if (mode === "limit" || mode === "bad") {
        gate.respond = (r) =>
          r.fulfill({
            status: mode === "limit" ? 429 : 400,
            headers: mode === "limit" ? { "Retry-After": "2" } : {},
            json: {},
          })
        await confirm()
        if (mode === "limit") {
          await expect(action).toBeDisabled()
          await expect(page.getByText(/Too many requests/)).toBeVisible()
          await expect(action).toBeEnabled()
        } else await expect(page.getByText(/Couldn’t save the preference/)).toBeVisible()
      } else {
        gate.respond = (r) => {
          if (mode === "lost") Object.assign(gate, { revision: "5", savedEnabled: false })
          gate.error = 503
          return r.abort("failed")
        }
        await confirm()
        await expect(status).toHaveText("Ordering status unavailable")
        const check = button("Check ordering status")
        await check.click()
        await expect(page.getByText(/Change unconfirmed/)).toBeVisible()
        gate.error = 0
        await check.click()
        if (mode === "lost") {
          await expect(status).toHaveText("New orders paused")
          await expect(page.getByText(/original change could not be confirmed/)).toBeVisible()
        } else {
          await expect(action).toHaveText("Retry original change")
          gate.respond = null
          await confirm()
          await expect(status).toHaveText("New orders paused")
          assert.deepEqual(gate.posts[0], gate.posts[1])
        }
      }
      assert.equal(gate.posts.length, mode === "uncertain" ? 2 : 1)
    }
    isolated.assertIsolated()
  })

async function settingsNavigate(page, section) {
  await page.locator("[data-fixture=" + section + "]").evaluate((node) => node.click())
  await expect(page).toHaveURL(new RegExp("/staff/" + section + "$"))
}
test("E4 shared publication, raw prices and navigation", async ({ isolated }) => {
  const { page, server, edit, gate, publish, confirm, status } = await settingsFixture(
    isolated,
    "en",
    1280,
    860,
  )
  await page.goto("/staff/menu")
  await page.getByRole("tab").nth(1).click()
  await page.getByRole("region", { name: "Drinks" }).getByLabel("French").fill("Boissons maison")
  await page.getByRole("tab").first().click()
  await edit.first().click()
  await page.getByLabel(/Dish name/).fill("Garden brunch")
  const price = page.locator("input[inputmode=decimal]").first()
  await price.fill("2.1234")
  await settingsNavigate(page, "restaurant")
  await page.locator("#profile-address").fill("24 rue des Oliviers")
  await publish.click()
  await expect(page.locator("main").getByRole("alert")).toContainText("Garden brunch")
  await confirm()
  await expect(status).toHaveText("New orders paused")
  assert.equal(server.writes.length, 0)
  await settingsNavigate(page, "menu")
  await edit.first().click()
  await expect(price).toHaveValue("2.1234")
  await price.fill("12.500")
  await settingsNavigate(page, "restaurant")
  await expect(page.locator("#profile-address")).toHaveValue("24 rue des Oliviers")
  await expect(page.getByText(/Includes unpublished menu edits/)).toBeVisible()
  await publish.click()
  await expect(publish).toHaveText("Saved")
  assert.equal(server.writes[0].items[0].name.en, "Garden brunch")
  assert.equal(server.writes[0].categories[1].name.fr, "Boissons maison")
  assert.equal(server.writes[0].settings.address, "24 rue des Oliviers")
  assert.equal(gate.posts.length, 1)
  isolated.assertIsolated()
})
test("E4 preserves catalog uncertainty and newer edits across ordering refresh", async ({ isolated }) => {
  const { page, button, server, uploads } = await lostPhotoSave(isolated, true)
  await page.route("**/api/admin/settings/ordering", (r) =>
    r.fulfill({
      json: { revision: "4", savedEnabled: true, effectiveEnabled: true },
    }),
  )
  await settingsNavigate(page, "restaurant")
  await expect(button("Pause new orders")).toBeEnabled()
  await page.locator("#profile-address").fill("Jardin")
  await page.evaluate(() => window.dispatchEvent(new Event("online")))
  const check = button("Check save status")
  await expect(check).toBeEnabled()
  await expect(button("Saved")).toHaveCount(0)
  await check.scrollIntoViewIfNeeded()
  await check.click()
  await expect(check).toHaveCount(0)
  await expect(page.locator("#profile-address")).toHaveValue("Jardin")
  await expect(button("Publish all changes")).toBeEnabled()
  assert.equal(uploads(), 1)
  assert.equal(server.writes.length, 1)
  isolated.assertIsolated()
})
test("E4 validation and catalog conflict retain the draft", async ({ isolated }) => {
  const { page, server, publish, gate } = await settingsFixture(isolated, "fr", 390, 844)
  await page.goto("/staff/restaurant")
  const url = page.locator("#profile-publicUrl")
  await url.fill("http://example.org")
  await expect(url).toHaveAttribute("aria-invalid", "true")
  await expect(publish).toBeDisabled()
  await url.fill("")
  const name = page.locator("#profile-name")
  await name.fill(" ")
  await expect(publish).toBeDisabled()
  await name.fill("Café Olive · Les jardins de la Médina · مطعم الزيتون")
  await page.locator("#profile-description").fill("Cuisine de saison et produits du marché. ".repeat(10))
  server.failure = 409
  await publish.click()
  await expect(page.locator("main").getByRole("alert")).toBeVisible()
  await expect(name).toHaveValue(/Médina/)
  assert.equal(gate.posts.length, 0)
  isolated.assertIsolated()
})
test("E4 navigation during a pending write preserves the exact command", async ({ isolated }) => {
  const { page, gate, confirm, action, status } = await settingsFixture(isolated)
  await page.goto("/staff/restaurant")
  const release = Promise.withResolvers()
  gate.respond = async (r) => {
    await release.promise
    return r.abort("failed")
  }
  await confirm()
  await expect(action).toBeDisabled()
  await settingsNavigate(page, "menu")
  release.resolve()
  await settingsNavigate(page, "restaurant")
  await expect(action).toHaveText("Retry original change")
  gate.respond = null
  await confirm()
  await expect(status).toHaveText("New orders paused")
  assert.equal(gate.posts.length, 2)
  assert.deepEqual(gate.posts[0], gate.posts[1])
  isolated.assertIsolated()
})
test("E4 authentication expiry removes ordering controls", async ({ isolated }) => {
  const { page, gate, confirm, action } = await settingsFixture(isolated)
  await page.goto("/staff/restaurant")
  await expect(action).toBeEnabled()
  gate.respond = (r) => r.fulfill({ status: 401, json: { error: "authentication_required" } })
  await page.route("**/api/me", (r) => r.fulfill({ json: { user: null } }))
  await confirm()
  await expect(page).toHaveURL(/\/admin\/login/)
  await expect(action).toHaveCount(0)
  assert.equal(gate.posts.length, 1)
  isolated.assertIsolated()
})

for (const scenario of ["pending 400", "pending 429", "cooldown 429"]) {
  test("E4 recovery across Settings navigation · " + scenario, async ({ isolated }) => {
    const { page, gate, confirm, status, action, publish, server } = await settingsFixture(isolated)
    // Allow the provider bootstrap, then prevent SessionSync from running operational reads.
    let bootstrap = true
    await page.route("**/api/me", (route) => {
      if (!bootstrap) return route.fulfill({ status: 503, json: {} })
      bootstrap = false
      return route.fallback()
    })
    await page.goto("/staff/restaurant")
    await expect(action).toBeEnabled()
    const name = page.locator("#profile-name")
    await name.fill("Café Olive · Jardin")
    const release = Promise.withResolvers()
    const limited = scenario.endsWith("429")
    const warning = page.getByText(/Too many requests/)
    gate.respond = async (route) => {
      await release.promise
      return route.fulfill({
        status: limited ? 429 : 400,
        headers: limited ? { "Retry-After": "3" } : {},
        json: { error: limited ? "rate_limited" : "invalid_request" },
      })
    }
    await confirm()
    await expect(action).toBeDisabled()
    if (scenario.startsWith("cooldown")) {
      release.resolve()
      await expect(warning).toBeVisible()
    }
    await settingsNavigate(page, "menu")
    await expect(page.locator("[data-product]").first()).toBeVisible()
    await settingsNavigate(page, "restaurant")
    await expect(status).toHaveText("Checking ordering status…")
    await expect(name).toHaveValue("Café Olive · Jardin")
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    )
    assert.equal(gate.reads, 1)
    release.resolve()
    if (limited) {
      await expect(warning).toBeVisible()
      await expect(action).toHaveCount(0)
      assert.equal(gate.reads, 1)
      Object.assign(gate, { revision: "5", savedEnabled: false })
    } else {
      await expect(page.getByText(/Couldn’t save the preference/)).toBeVisible()
    }
    await expect(status).toHaveText(limited ? "New orders paused" : "New orders enabled", { timeout: 6500 })
    await expect(action).toHaveText(limited ? "Enable new orders" : "Pause new orders")
    await expect(action).toBeEnabled()
    await expect(warning).toHaveCount(0)
    await expect(name).toHaveValue("Café Olive · Jardin")
    await expect(publish).toBeEnabled()
    assert.equal(gate.reads, 2)
    assert.equal(gate.posts.length, 1)
    assert.equal(server.writes.length, 0)
    isolated.assertIsolated()
  })
}

test("Club QR blocks stale actions through delayed generation, failure and retry", async ({ isolated }) => {
  const { page, publish } = await settingsFixture(isolated)
  await page.addInitScript(() => {
    window.controlQr = render => new Promise((resolve, reject) => {
      window.qrJobs.push({ finish: () => resolve(render()), fail: () => reject(new Error("fixture")) })
    })
    window.qrJobs = []
  })
  const buttons = page.locator("main button")
  const image = page.locator("[data-club-qr] svg")
  await page.goto("/staff/club")
  await page.waitForFunction(() => window.qrJobs.length > 0)
  await expect(buttons).toHaveCount(3)
  for (const b of await buttons.all()) await expect(b).toBeDisabled()
  await page.locator('#admin-nav a[href$="/restaurant"]').click()
  await page.locator("#profile-publicUrl").fill("https://next.example")
  const save = page.waitForResponse(r => r.url().endsWith("/api/admin/catalog") && r.request().method() === "PUT")
  await publish.click()
  await save
  await page.evaluate(() => { window.oldJobs = window.qrJobs.splice(0) })
  await page.locator('#admin-nav a[href$="/club"]').click()
  await page.waitForFunction(() => window.qrJobs.length > 0)
  await page.evaluate(() => window.qrJobs.at(-1).fail())
  await expect(page.locator("main").getByRole("alert")).toContainText("Couldn’t prepare")
  await page.evaluate(() => { window.qrJobs.length = 0 })
  await page.getByRole("button", { name: "Try again" }).click()
  await page.waitForFunction(() => window.qrJobs.length > 0)
  await page.evaluate(() => window.qrJobs.at(-1).finish())
  await expect(image).toBeVisible()
  const before = await image.innerHTML()
  await page.evaluate(async () => {
    for (const job of window.oldJobs) job.finish()
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
  })
  await expect(page.locator("#membership-url")).toHaveText("https://next.example/club")
  assert.equal(await image.innerHTML(), before)
  isolated.assertIsolated()
})

for (const action of ["Download SVG", "Print invitation"]) {
  test("Club QR clears failed attempts on retry of " + action, async ({ isolated }) => {
    const { page } = await settingsFixture(isolated)
    await page.goto("/staff/club")
    await expect(page.locator("[data-club-qr] svg")).toBeVisible()
    const status = page.locator("main p[role=status]")
    const button = page.getByRole("button", { name: action })
    await page.evaluate(() => {
      const create = URL.createObjectURL
      window.attempts = 0
      function attempt() {
        if (++window.attempts <= 2) throw new Error("fixture")
      }
      window.print = attempt
      URL.createObjectURL = blob => {
        attempt()
        return create.call(URL, blob)
      }
    })
    for (const count of [1, 2]) {
      await button.click()
      await expect.poll(() => page.evaluate(() => window.attempts)).toBe(count)
      await expect(status).toContainText("Couldn’t complete this action")
    }
    const download = action === "Download SVG" && page.waitForEvent("download")
    await button.click()
    if (download) assert.equal((await download).suggestedFilename(), "membership-qr.svg")
    await expect.poll(() => page.evaluate(() => window.attempts)).toBe(3)
    await expect(status).toBeEmpty()
    isolated.assertIsolated()
  })
}

test("Club QR reports only the latest action while clipboard writes are pending", async ({ isolated }) => {
  const { page } = await settingsFixture(isolated)
  await page.goto("/staff/club")
  const copy = page.getByRole("button", { name: "Copy link" })
  const status = page.locator("main p[role=status]")
  await page.evaluate(() => {
    const delayed = Promise.withResolvers()
    window.finishCopy = delayed.resolve
    const writes = [() => Promise.reject(), () => Promise.resolve(), () => delayed.promise]
    Object.defineProperty(navigator, "clipboard", { value: { writeText: () => writes.shift()() } })
    window.print = () => { throw new Error("fixture") }
  })
  await copy.click()
  await expect(status).toContainText("copy it manually")
  await copy.click()
  await expect(status).toHaveText("Link copied.")
  await copy.click()
  await expect(status).toBeEmpty()
  await page.getByRole("button", { name: "Print invitation" }).click()
  await expect(status).toContainText("Couldn’t complete this action")
  await page.evaluate(async () => {
    window.finishCopy()
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
  })
  await expect(status).toContainText("Couldn’t complete this action")
  isolated.assertIsolated()
})

test("Club QR uses only published settings while preserving restaurant drafts", async ({ isolated }) => {
  const { page, publish, server } = await settingsFixture(isolated)
  const club = page.locator('#admin-nav a[href$="/club"]')
  const settings = page.locator('#admin-nav a[href$="/restaurant"]')
  const url = page.locator("#membership-url")
  const editor = page.locator("#profile-publicUrl")
  await page.goto("/staff/restaurant")
  const updated = "https://new.example.org/location?table=2"
  await editor.fill(updated)
  await club.click()
  await expect(url).toHaveText("https://cafe.example.org/club")
  await expect(page.locator("[data-club-qr] svg")).toBeVisible()
  await settings.click()
  await expect(editor).toHaveValue(updated)
  await editor.fill(server.catalog.settings.publicUrl)
  await club.click()
  await expect(url).toHaveText("https://cafe.example.org/club")
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", { value: {
      writeText: text => new Promise(resolve => {
        window.finishCopy = () => { window.copied = text; resolve() }
      }),
    } })
  })
  await page.getByRole("button", { name: "Copy link" }).click()
  await page.waitForFunction(() => !!window.finishCopy)
  await settings.click()
  await editor.fill(updated)
  await publish.click()
  await expect.poll(() => server.catalog.settings.publicUrl).toBe(updated)
  await club.click()
  await expect(url).toHaveText("https://new.example.org/club")
  await expect(page.locator("[data-club-qr] svg")).toBeVisible()
  await page.evaluate(async () => {
    window.finishCopy()
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
  })
  assert.equal(await page.evaluate(() => window.copied), "https://cafe.example.org/club")
  await expect(page.locator("main p[role=status]")).toBeEmpty()
  await expect(url).toHaveText("https://new.example.org/club")
  isolated.assertIsolated()
})

const shellLinks = (page) => page.locator("#admin-nav a")
async function verifyShell(page, selector) {
  await expect(selector).toBeVisible()
  await expect(shellLinks(page)).toHaveCount(6)
  await expect(page.locator("#admin-nav [aria-current=page]")).toHaveCount(1)
  await page.evaluate(() => document.fonts.ready)
  const metrics = await page.evaluate(
    (sel) => {
      const nav = document.querySelector("#admin-nav")
      const rect = (n) => n.getBoundingClientRect()
      const links = [...nav.querySelectorAll("a")]
      return {
        first: rect(sel).y,
        overflow: document.documentElement.scrollWidth - innerWidth,
        minW: Math.min(...links.map((l) => rect(l).width)),
        minH: Math.min(...links.map((l) => rect(l).height)),
      }
    },
    await selector.elementHandle(),
  )
  assert.ok(metrics.first >= 0 && metrics.first < page.viewportSize().height)
  assert.equal(metrics.overflow, 0)
  assert.ok(metrics.minW >= 44 && metrics.minH >= 44)
}
for (const [lang, w, h] of [
  ...settingsSizes,
  ["fr", 320, 720],
  ["ar", 430, 932],
  ["en", 1023, 768],
  ["en", 844, 390],
])
  test("E5 navigation " + lang + w, async ({ isolated }) => {
    const { page, server, publish } = await settingsFixture(isolated, lang, w, h)
    if (w === 430)
      server.catalog.settings.name = "حديقة الزيتون · Café Olive de la Médina et terrasse panoramique"
    await page.goto("/staff/restaurant")
    const action = page.locator("[data-ordering-action]")
    await verifyShell(page, action)
    const links = shellLinks(page)
    assert.deepEqual(
      await links.evaluateAll((nodes) => nodes.map((n) => new URL(n.href).pathname.split("/").pop())),
      ["tables", "orders", "menu", "history", "club", "restaurant"],
    )
    await expect(links.last()).toHaveAttribute("aria-current", "page")
    if (w < 1024) {
      await expect(page.locator("#admin-nav")).toHaveCSS("position", "fixed")
      assert.equal(
        (await links.first().boundingBox()).x > (await links.last().boundingBox()).x,
        lang === "ar",
      )
      if (w === 320 && lang === "en") {
        await page.addStyleTag({ content: "html{font-size:200%} #admin-nav{padding-bottom:24px}" })
        await verifyShell(page, action)
      }
      await page.locator("#profile-tagline").fill("New hours")
      await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
      await expect
        .poll(async () => {
          const b = await publish.boundingBox()
          return (await page.locator("#admin-nav").boundingBox()).y - b.y - b.height
        })
        .toBeGreaterThanOrEqual(0)
    } else {
      const toggle = page.locator(".admin-toggle")
      await toggle.click()
      await expect(toggle).toHaveAttribute("aria-expanded", "false")
      await verifyShell(page, action)
      await expect(links.first()).toHaveAccessibleName("Tables")
      await page.mouse.move(600, 80)
      await toggle.focus()
      await page.keyboard.press("Tab")
      await expect(links.first()).toBeFocused()
      await expect(links.first().locator("span")).toBeVisible()
      await toggle.click()
      await expect(toggle).toHaveAttribute("aria-expanded", "true")
    }
    isolated.assertIsolated()
  })
test("E5 Tables, settlement and management", { tag: "@workflow" }, async ({ isolated }) => {
  const { page, state } = await workspace(isolated)
  await page.setViewportSize({ width: 375, height: 820 })
  await page.goto("/staff/tables")
  const card = page.locator("[data-service-table]").first()
  await verifyShell(page, card)
  await card.click()
  await page.locator('[data-slot="sheet-content"] fieldset button').first().click()
  await expect(page.getByRole("dialog").last().getByRole("button").first()).toBeFocused()
  await expect(page.getByRole("navigation")).toHaveCount(0)
  await page.keyboard.press("Escape")
  await page.keyboard.press("Escape")
  assert.equal(state.posts.length, 0)
  await page.getByRole("link", { name: "Manage", exact: true }).click()
  await expect(page).toHaveURL(/manage=1/)
  await expect(shellLinks(page).first()).toHaveAttribute("aria-current", "page")
  isolated.assertIsolated()
})
test("E5 receipt isolation", async ({ isolated }) => {
  const { page, records, sheet } = await historyFixture(isolated)
  await page.goto("/staff/history")
  await verifyShell(page, records.first())
  await records.first().press("Enter")
  await expect(sheet).toBeVisible()
  await expect(page.getByRole("navigation")).toHaveCount(0)
  await page.keyboard.press("Escape")
  await expect(records.first()).toBeFocused()
  isolated.assertIsolated()
})
test("E5 French service", async ({ isolated }) => {
  const { page } = await reviewTicket(isolated, "pending", "fr")
  await verifyShell(page, page.locator("ol > li").first())
  isolated.assertIsolated()
})
test("E5 Arabic menu and categories", async ({ isolated }) => {
  const { page } = await menuService(isolated, "ar")
  await page.goto("/staff/menu")
  await verifyShell(page, page.locator("[data-product]").first())
  await page.setViewportSize({ width: 1440, height: 940 })
  await page.goto("/staff/categories")
  await expect(page.getByRole("tab").last()).toHaveAttribute("aria-selected", "true")
  await expect(shellLinks(page).nth(2)).toHaveAttribute("aria-current", "page")
  isolated.assertIsolated()
})
  test("E5 admin entry, logout and keyboard sign-in", { tag: "@workflow" }, async ({ isolated }) => {
    const { page, button } = await settingsFixture(isolated)
    await mockTables(page, [firstOrderId])
    let signedIn = true
    await page.route("**/api/me", (r) => r.fulfill({ json: { user: signedIn ? { name: "Staff" } : null } }))
    await page.route("**/api/auth/signout", (r) => {
      signedIn = false
      return r.fulfill({ json: {} })
    })
    await page.route("**/api/auth/login", (r) => {
      signedIn = true
      return r.fulfill({ json: {} })
    })
    const destination = "/admin/tables"
    await page.goto("/admin")
    await expect(page).toHaveURL(destination)
    await expect(shellLinks(page)).toHaveCount(6)
    await page.goto("/admin/login")
    await expect(page).toHaveURL(destination)
    await shellLinks(page).last().click()
    await expect(page).toHaveURL("/admin/restaurant")
    await button("Account").click()
    await expect(page.getByRole("dialog").getByRole("link")).toHaveAttribute("href", "/menu")
    await button("Sign out").click()
    const password = page.locator("input[type=password]")
    await expect(password).toBeVisible()
    await page.goBack()
    await expect(page).toHaveURL("/admin/login")
    await expect(shellLinks(page)).toHaveCount(0)
    await password.fill("fixture")
    await password.press("Enter")
    await expect(page).toHaveURL(destination)
    await expect(shellLinks(page)).toHaveCount(6)
    {
      // Start the compatibility redirect on a fresh page after login.
      const qr = await page.context().newPage()
      await qr.route("**/api/me", r => r.fulfill({json:{user:{name:"Staff"}}}))
      await qr.route("**/api/admin/catalog", r => r.fulfill({json:{revision:0}}))
      await qr.route("**/api/admin/tables", r => r.fulfill({json:{tables:[]}}))
      await qr.goto("/admin/qr")
      await expect(qr).toHaveURL("/admin/tables?manage=1")
      await expect(shellLinks(qr).first()).toHaveAttribute("aria-current", "page")
    }
    isolated.assertIsolated()
  })
test("E5 leave editor after conflict, preserve raw inputs and photo across history", async ({ isolated }) => {
  const { page, edit, button, server } = await settingsFixture(isolated)
  // Local photo previews are permitted by the administration CSP only.
  await page.goto("/admin/menu")
  await verifyShell(page, page.locator("[data-product]").first())
  await edit.first().click()
  const name = page.getByLabel(/Dish name/)
  await name.fill("House recipe")
  const settings = shellLinks(page).last()
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
  const done = page.getByRole("button", { name: "Done editing" }).last()
  const box = await done.boundingBox()
  assert.ok(box.y + box.height <= (await page.locator("#admin-nav").boundingBox()).y)
  await settings.press("Enter")
  await expect(button("Continue editing")).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(settings).toBeFocused()
  server.failure = 409
  await settings.click()
  await button("Publish all and leave").click()
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("could not be saved")
  await button("Continue editing").click()
  await expect(name).toHaveValue("House recipe")
  const prices = page.locator("input[inputmode=decimal]")
  await prices.first().fill("1.2345")
  await prices.last().fill("2,75")
  await page
    .locator("input[type=file]")
    .setInputFiles(fileURLToPath(new URL("../../public/images/bowl.jpg", import.meta.url)))
  await expect(page.locator('img[src^="blob:"]')).toBeVisible()
  await settings.click()
  await button("Keep draft and leave").click()
  await page.locator("#profile-tagline").fill("New hours")
  await page.goBack()
  await expect(page.locator('img[src^="blob:"]')).toBeVisible()
  await edit.first().click()
  await expect(name).toHaveValue("House recipe")
  await expect(prices.first()).toHaveValue("1.2345")
  await expect(prices.last()).toHaveValue("2,75")

  await expect(page.getByText(/upload and publish the photo/)).toBeVisible()
  await expect(page.locator('img[src^="blob:"]')).toBeVisible()
  await page.goForward()
  await expect(page.locator("#profile-tagline")).toHaveValue("New hours")
  assert.equal(server.writes.length, 1)
  isolated.assertIsolated()
})
for (const save of [false, true])
  test("E5 explicit editor exit, publish " + save, async ({ isolated }) => {
    const { page, edit, button, server } = await settingsFixture(isolated)
    await page.goto("/staff/menu")
    await edit.first().click()
    const name = page.getByLabel(/Dish name/)
    await name.fill("House recipe")
    await shellLinks(page).last().click()
    await button(save ? "Publish all and leave" : "Discard dish edits and leave").click()
    await expect(page.locator("#profile-tagline")).toBeVisible()
    await shellLinks(page).nth(2).click()
    await edit.first().click()
    await expect(name).toHaveValue(save ? "House recipe" : "Shakshuka")
    assert.equal(server.writes.length, Number(save))
    isolated.assertIsolated()
  })
test("E5 uncertain ordering survives Tables until explicit retry", async ({ isolated }) => {
  const { page, gate, action, confirm } = await settingsFixture(isolated)
  await mockTables(page, [firstOrderId])
  await page.goto("/staff/restaurant")
  gate.respond = (r) => r.abort("failed")
  await confirm()
  await expect(action).toContainText("Retry original change")
  await shellLinks(page).first().click()
  await expect(page.locator("[data-service-table]").first()).toBeVisible()
  await shellLinks(page).last().click()
  await expect(action).toContainText("Retry original change")
  assert.equal(gate.posts.length, 1)
  gate.respond = null
  await confirm()
  await expect.poll(() => gate.posts.length).toBe(2)
  assert.deepEqual(gate.posts[0], gate.posts[1])
  isolated.assertIsolated()
})
test("E5 an expired session removes navigation and the protected draft", { tag: "@workflow" }, async ({ isolated }) => {
  const { page } = await settingsFixture(isolated)
  await page.goto("/admin/restaurant")
  await page.locator("#profile-tagline").fill("Draft before expiry")
  await page.route("**/api/me", (r) => r.fulfill({ json: { user: null } }))
  await page.evaluate(() => window.dispatchEvent(new Event("online")))
  await expect(page).toHaveURL("/admin/login")
  await expect(shellLinks(page)).toHaveCount(0)
  await expect(page.locator("#profile-tagline")).toHaveCount(0)
  isolated.assertIsolated()
})

async function editorHistory(isolated, start = "menu", language = "en") {
  await isolated.context.addCookies(
    ["fixture-probe"].map((name) => ({ name, value: "1", url: baseURL })),
  )
  const fixture = await settingsFixture(isolated, language)
  const { page, server, button } = fixture
  server.catalog.items[0].price = 12000
  server.catalog.items[1].category = "group-1"
  server.catalog.items[5].category = "group-2"
  const uploads = []
  await page.route("**/api/admin/images", (r) => {
    uploads.push(r.request().postDataBuffer().length)
    return r.fulfill({ status: 201, json: { imageId: "2".repeat(32) } })
  })
  await page.goto("/admin/" + start)
  const settings = shellLinks(page).last()
  await expect(settings).toBeVisible()
  const name = page.getByLabel(/Dish name/)
  const prices = page.locator("input[inputmode=decimal]")
  const open = async (id = "dish-0") => page.locator('[data-edit="' + id + '"]').click()
  const draft = async () => JSON.parse(await page.locator("[data-draft-probe]").textContent())
  const exit = async (label = "Keep draft and leave") => {
    await settings.click()
    await button(label).click()
    await expect(page.locator("#profile-tagline")).toBeVisible()
  }
  const photo = async (file) => {
    await page
      .locator("input[type=file]")
      .setInputFiles(fileURLToPath(new URL("../../public/images/" + file, import.meta.url)))
    await expect(page.locator('img[src^="blob:"]')).toBeVisible()
  }
  return { ...fixture, settings, name, prices, open, draft, exit, photo, uploads }
}

test("E5-R1 keep, reopen and discard restores the retained photo, prices and option before publication", async ({
  isolated,
}) => {
  const { page, button, server, gate, open, name, prices, draft, exit, photo, uploads } =
    await editorHistory(isolated)
  // Preview URLs are recreated on remount. Track the actual File backing each URL
  // in this isolated page without changing the browser's creation or revocation.
  const sources = await page.evaluateHandle(() => {
    const files = new Map()
    const create = URL.createObjectURL.bind(URL)
    URL.createObjectURL = (file) => {
      const url = create(file)
      files.set(url, file)
      return url
    }
    return files
  })
  await open()
  const preview = page.locator('img[src^="blob:"]')
  const checkPreview = async (file, width, height) => {
    await expect(preview).toBeVisible()
    await expect.poll(() => preview.evaluate((img, files) => files.get(img.currentSrc)?.name, sources)).toBe(file)
    const result = await preview.evaluate(async (img, files) => {
      await img.decode()
      // Exact native pixels avoid rounding differences from thumbnail resampling.
      const canvas = document.createElement("canvas")
      canvas.width = img.naturalWidth
      canvas.height = img.naturalHeight
      const ctx = canvas.getContext("2d", { willReadFrequently: true })
      ctx.drawImage(img, 0, 0)
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data
      const digest = async (data) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", data)))
      return {
        size: [canvas.width, canvas.height],
        varied: new Uint32Array(pixels.buffer).some((pixel, _, all) => pixel !== all[0]),
        source: await digest(await files.get(img.currentSrc).arrayBuffer()),
        decoded: await digest(pixels),
      }
    }, sources)
    assert.deepEqual(result.size, [width, height])
    assert.ok(result.varied, "Preview must not be blank")
    const fixture = await readFile(new URL("../../public/images/" + file, import.meta.url))
    assert.deepEqual(result.source, Array.from(createHash("sha256").update(fixture).digest()))
    return result.decoded
  }
  const edit = async (n, p, o, file) => {
    await name.fill(n)
    await prices.first().fill(p)
    await prices.last().fill(o)
    await prices.last().blur()
    await photo(file)
  }
  assert.equal((await draft()).catalog.items[0].price, 12000)
  await edit("Garden eggs", "14.000", "2.25", "bowl.jpg")
  const first = await draft()
  assert.deepEqual(first.raw, { "dish-0": "14.000", "dish-0/egg": "2.25" })
  const original = await checkPreview("bowl.jpg", 800, 533)
  const retained = async () => {
    await expect(name).toHaveValue("Garden eggs")
    await expect(prices.first()).toHaveValue("14.000")
    await expect(prices.last()).toHaveValue("2.25")
    const current = await draft()
    assert.deepEqual(current.catalog.items, first.catalog.items)
    assert.deepEqual(current.raw, first.raw)
    assert.equal(current.files["dish-0"], "bowl.jpg")
    assert.deepEqual(await checkPreview("bowl.jpg", 800, 533), original)
  }
  await exit()
  const tagline = page.locator("#profile-tagline")
  await tagline.fill("Evening service")
  await page.goBack()
  await open()
  await retained()
  await edit("Terrace eggs", "16.000", "3.500", "toast.jpg")
  const second = await draft()
  assert.equal(second.catalog.items[0].price, 16000)
  assert.equal(second.catalog.items[0].options[0].price, 3500)
  assert.equal(second.catalog.items[0].name.en, "Terrace eggs")
  assert.equal((await draft()).files["dish-0"], "toast.jpg")
  assert.notDeepEqual(await checkPreview("toast.jpg", 733, 1100), original)
  await exit("Discard dish edits and leave")
  await expect(tagline).toHaveValue("Evening service")
  await page.goBack()
  await open()
  await retained()
  assert.deepEqual([server.writes.length, uploads.length, gate.posts.length], [0, 0, 0])
  await button("Save changes").click()
  await expect(button("Saved")).toBeVisible()
  assert.deepEqual([server.writes.length, uploads.length, gate.posts.length], [1, 1, 0])
  const [body] = server.writes
  assert.equal(body.settings.tagline, "Evening service")
  assert.deepEqual(body.items[0], {
    ...first.catalog.items[0],
    price: 14000,
    image: { kind: "uploaded", imageId: "2".repeat(32) },
  })
  assert.deepEqual(
    body.items[0].options.map(({ id, price }) => [id, price]),
    [["egg", 2250]],
  )
  isolated.assertIsolated()
})

test("E5-R1 direct Back preserves the dirty dish and Forward starts a new edit snapshot", async ({
  isolated,
}) => {
  const { page, open, name, prices, server, button, draft, photo, uploads } = await editorHistory(
    isolated,
    "restaurant",
  )
  await shellLinks(page).nth(2).click()
  await open()
  await name.fill("Eggs with mint")
  await prices.first().fill("14.000")
  await photo("bowl.jpg")
  const before = await draft()
  await page.goBack()
  await expect(page.locator("#profile-tagline")).toBeVisible()
  await page.goForward()
  await open()
  await expect(name).toHaveValue("Eggs with mint")
  await expect(page.locator('img[src^="blob:"]')).toBeVisible()
  await name.fill("Later edit")
  await button("Discard dish edits").click()
  await expect(page.locator("[data-product]").first()).toContainText("Eggs with mint")
  assert.deepEqual(await draft(), before)
  assert.deepEqual([server.writes.length, uploads.length], [0, 0])
  isolated.assertIsolated()
})

test("E5-R1 retained unpublished dish survives second discard, fresh creation does not", async ({
  isolated,
}) => {
  const { page, button, server, draft, open, exit, name, prices } = await editorHistory(isolated)
  await button("Add dish").click()
  await expect(page.getByText(/Discard removes this new dish/)).toBeVisible()
  await shellLinks(page).last().press("Enter")
  await expect(page.getByRole("dialog")).toContainText("Discard removes this new dish")
  await page.keyboard.press("Escape")
  await button("Discard dish edits").click()
  await expect(page.locator("[data-product]")).toHaveCount(7)
  await button("Add dish").click()
  await name.fill("Olive plate")
  await prices.first().fill("4.500")
  await exit()
  const before = await draft()
  assert.equal(before.catalog.items.length, 8)
  const id = before.catalog.items.at(-1).id
  await page.goBack()
  await open(id)
  await expect(page.getByText(/Discard undoes changes/)).toBeVisible()
  await name.fill("Temporary")
  await exit("Discard dish edits and leave")
  assert.deepEqual(
    (await draft()).catalog.items.map((i) => i.id),
    before.catalog.items.map((i) => i.id),
  )
  assert.deepEqual(await draft(), before)
  await page.goBack()
  await open(id)
  await expect(name).toHaveValue("Olive plate")
  await expect(prices.first()).toHaveValue("4.500")
  assert.equal(server.writes.length, 0)
  isolated.assertIsolated()
})

test("E5-R1 discard protects category identity, raw prices and other draft edits", async ({ isolated }) => {
  const { page, button, server, draft, open, exit, name, prices } = await editorHistory(isolated)
  await open("dish-1")
  await name.fill("Toast special")
  await button("Done editing").first().click()
  await open()
  await prices.first().fill("")
  await prices.last().fill("2,75")
  await exit()
  await page.goBack()
  await open()
  const before = await draft()
  assert.equal(before.raw["dish-0"], "")
  assert.equal(before.raw["dish-0/egg"], "2,75")
  await prices.first().fill("15.000")
  await prices.last().fill("3.000")
  const group = page.locator("main").getByRole("combobox")
  await group.selectOption("group-1")
  const tabs = page.getByRole("tab")
  await tabs.last().click()
  await expect(button("Delete Breakfast")).toBeDisabled()
  await expect(button("Delete Breakfast")).toHaveAccessibleDescription(/Finish editing/)
  await page.getByRole("region", { name: "Drinks" }).getByLabel("French").fill("Boissons maison")
  await button("Move Breakfast down").click()
  await tabs.first().click()
  await button("Discard dish edits").click()
  await open()
  await expect(group).toHaveValue("group-0")
  await expect(prices.first()).toHaveValue("")
  await expect(prices.last()).toHaveValue("2,75")
  const after = await draft()
  assert.deepEqual(after.raw, before.raw)
  assert.deepEqual(after.catalog.items, before.catalog.items)
  assert.equal(after.catalog.items[1].name.en, "Toast special")
  assert.equal(after.catalog.categories[0].name.fr, "Boissons maison")
  await button("Save changes").click()
  await expect(prices.first()).toHaveAttribute("aria-invalid", "true")
  assert.equal(server.writes.length, 0)
  isolated.assertIsolated()
})

test("E5-R1 uncertain publication survives a fresh editing session until explicit verification", async ({
  isolated,
}) => {
  const { page, open, photo, settings, button, name, draft, exit, uploads, server, gate } =
    await editorHistory(isolated)
  await page.route("**/api/admin/catalog", (r) => {
    if (r.request().method() !== "PUT") return r.fallback()
    const body = r.request().postDataJSON()
    server.writes.push(body)
    server.catalog = { ...body, revision: body.revision + 1 }
    server.approved = false
    return r.abort("failed")
  })
  await open()
  await photo("bowl.jpg")
  await settings.press("Enter")
  await button("Publish all and leave").click()
  const dialog = page.getByRole("dialog")
  await expect(dialog.getByRole("alert")).toContainText("unconfirmed")
  await expect(dialog.getByRole("button", { name: /Discard/ })).toHaveCount(0)
  await button("Continue editing").click()
  await expect(settings).toBeFocused()
  await name.fill("Newer draft")
  await exit()
  const check = button("Check save status")
  await expect(check).toBeEnabled()
  await page.goBack()
  await open()
  await name.fill("Second draft")
  await button("Discard dish edits").click()
  await expect(check).toBeEnabled()
  const current = await draft()
  assert.equal(current.saveUncertain, "pending")
  assert.equal(current.catalog.items[0].name.en, "Newer draft")
  assert.equal(current.files["dish-0"], "bowl.jpg")
  await expect(button("Saved")).toHaveCount(0)
  await check.click()
  await expect(check).toHaveCount(0)
  const reconciled = await draft()
  assert.equal(reconciled.catalog.revision, 8)
  assert.equal(reconciled.catalog.items[0].name.en, "Newer draft")
  assert.equal(reconciled.dirty, true)
  assert.equal(reconciled.saveUncertain, null)
  assert.deepEqual([server.writes.length, uploads.length, gate.posts.length], [1, 1, 0])
  isolated.assertIsolated()
})

test("E5-R1 rapid publication and Back cannot replay or redirect after leaving the editor", async ({
  isolated,
}) => {
  const { page, open, button, name, server, draft, gate } = await editorHistory(isolated, "restaurant")
  await mockTables(page, [firstOrderId])
  await shellLinks(page).nth(2).click()
  await open()
  await name.fill("Garden eggs")
  let release
  const pending = new Promise((resolve) => {
    release = resolve
  })
  await page.route("**/api/admin/catalog", async (r) => {
    if (r.request().method() === "PUT") await pending
    return r.fallback()
  })
  const tables = shellLinks(page).first()
  const point = await tables.boundingBox()
  await tables.press("Enter")
  await expect(button("Continue editing")).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(tables).toBeFocused()
  await tables.press("Enter")
  const publish = button("Publish all and leave")
  await expect(publish).toBeVisible()
  const requests = []
  page.on("request", (r) => {
    if (r.method() === "PUT") requests.push(r.url())
  })
  await publish.evaluate((b) => {
    b.click()
    b.click()
  })
  await expect(page.getByRole("dialog").getByRole("button").nth(2)).toBeDisabled()
  await page.mouse.dblclick(point.x + 12, point.y + 10)
  await expect(page).toHaveURL("/admin/menu")
  await page.goBack()
  await expect(page.locator("#profile-tagline")).toBeVisible()
  release()
  await expect.poll(async () => (await draft()).catalog.revision).toBe(8)
  await expect(page).toHaveURL("/admin/restaurant")
  assert.deepEqual([requests.length, server.writes.length, gate.posts.length], [1, 1, 0])
  isolated.assertIsolated()
})

for (const expiry of [false, true])
  test(
    "E5-R1 clears product data, price and file on " + (expiry ? "expiry" : "logout"),
    async ({ isolated }) => {
      const { page, open, button, name, prices, photo, draft, server, uploads } =
        await editorHistory(isolated)
      await open()
      await name.fill("Discard on session end")
      await prices.first().fill("1,2")
      await photo("bowl.jpg")
      await page.route("**/api/me", (r) => r.fulfill({ json: { user: null } }))
      if (expiry) await page.evaluate(() => window.dispatchEvent(new Event("online")))
      else {
        await page.route("**/api/auth/signout", (r) => r.fulfill({ json: {} }))
        await button("Account").click()
        page.once("dialog", (d) => d.accept())
        await button("Sign out").click()
      }
      await expect(page).toHaveURL("/admin/login")
      const cleared = await draft()
      assert.deepEqual(cleared.files, {})
      assert.deepEqual(cleared.raw, {})
      assert.equal(cleared.dirty, false)
      assert.equal(
        cleared.catalog.items.some((i) => i.name.en === "Discard on session end"),
        false,
      )
      assert.deepEqual([server.writes.length, uploads.length], [0, 0])
      isolated.assertIsolated()
    },
  )

test("E5-R1 rejected publication stays in the editor and later discard restores the kept version", async ({
  isolated,
}) => {
  const { page, button, open, settings, server, name, exit, draft } = await editorHistory(isolated)
  await open()
  server.failure = 409
  await name.fill("Rejected version")
  await settings.press("Enter")
  await button("Publish all and leave").click()
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("could not be saved")
  await button("Continue editing").click()
  await expect(settings).toBeFocused()
  await expect(name).toHaveValue("Rejected version")
  await name.fill("Retained after conflict")
  await exit()
  const kept = await draft()
  await page.goBack()
  await open()
  await name.fill("Later edit")
  await button("Discard dish edits").click()
  await expect(page.locator("[data-product]").first()).toContainText("Retained after conflict")
  assert.deepEqual(await draft(), kept)
  assert.equal(server.writes.length, 1)
  assert.equal(server.writes[0].items[0].name.en, "Rejected version")
  isolated.assertIsolated()
})

for (const [language, copy] of [
  ["fr", "modifications précédentes"],
  ["ar", "المسودات السابقة"],
])
  test("E5-R1 localized discard scope " + language, async ({ isolated }) => {
    const { page, open, settings, prices } = await editorHistory(isolated, "menu", language)
    await open()
    await prices.first().fill("14.000")
    await settings.press("Enter")
    const dialog = page.getByRole("dialog")
    await expect(dialog).toContainText(copy)
    await expect(dialog).toHaveAttribute("dir", language === "ar" ? "rtl" : "ltr")
    await expect(dialog.getByRole("button").first()).toBeFocused()
    assert.equal(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth), 0)
    await page.keyboard.press("Escape")
    await expect(settings).toBeFocused()
    isolated.assertIsolated()
  })

async function discovery(
  isolated,
  language = "en",
  width = 375,
  height = 820,
  mode = "normal",
  path = "/t/" + tokenA,
) {
  await isolated.context.addCookies([
    { name: "fixture-discovery", value: mode, url: baseURL },
    { name: "clickmenu-language", value: language, url: baseURL },
  ])
  const page = await isolated.context.newPage()
  await page.setViewportSize({ width, height })
  await page.emulateMedia({ reducedMotion: "reduce" })
  const photos = [
    "shakshuka",
    "toast",
    "iced-latte",
    "cheesecake",
    "salad",
    "pastry",
    "mint-tea",
    "orange-cake",
  ]
  await page.route("**/api/images/*", async (r) => {
    const id = Number(r.request().url().split("/").pop()[0])
    if (id === 9) return r.fulfill({ status: 404 })
    return r.fulfill({
      path: fileURLToPath(new URL("../../public/images/" + photos[id - 1] + ".jpg", import.meta.url)),
      contentType: "image/jpeg",
    })
  })
  await page.goto(path)
  const items = page.locator("#menu article")
  const dialog = page.getByRole("dialog")
  const rail = page.locator("#menu [role=group]").first()
  if (path.startsWith("/t/")) await expect(items.first().locator("button").nth(1)).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  return { page, items, dialog, rail }
}
const noPageOverflow = async (page) =>
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0)
for (const lang of ["en", "fr", "ar"]) {
  test("F1 options, totals, focus and persisted configurations in " + lang, lang === "fr" ? { tag: "@workflow" } : {}, async ({ isolated }) => {
    const { page, items, dialog } = await discovery(isolated, lang)
    const key = "tabletap:dine-in-cart:visit:" + (await scopedId(page, tokenA))
    const cart = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key) || "[]"), key)
    const opener = items.first().getByRole("button").last()
    const boxes = dialog.getByRole("checkbox")
    const buttons = dialog.getByRole("button")
    const total = buttons.last().locator(".money")
    const amount = (value) => value.replace(".", lang === "en" ? "." : ",") + " TND"
    await expect(items.first().locator(".money")).toHaveText(amount("12"))
    await opener.press("Enter")
    await expect(dialog).toHaveAttribute("dir", lang === "ar" ? "rtl" : "ltr")
    await expect(buttons.nth(1)).toBeDisabled()
    await boxes.last().check()
    await expect(total).toHaveText(amount("12"))
    await workflowShot(page, "options")
    await page.keyboard.press("Escape")
    await expect(opener).toBeFocused()
    assert.deepEqual(await cart(), [])
    for (const distinct of [false, false, true]) {
      await opener.click()
      await expect(dialog.locator("input:checked")).toHaveCount(0)
      await expect(dialog.locator("output")).toHaveText("1")
      await boxes.nth(1).check()
      await boxes.first().check()
      await buttons.nth(2).click()
      await expect(total).toHaveText(amount("28.500"))
      if (distinct) {
        await boxes.first().uncheck()
        await expect(total).toHaveText(amount("25.500"))
      }
      await buttons.last().evaluate((b) => {
        b.click()
        b.click()
      })
      await expect(dialog).toHaveCount(0)
    }
    await expect.poll(cart).toEqual([
      { key: "eggs:bread,egg", itemId: "eggs", quantity: 4, optionIds: ["bread", "egg"] },
      { key: "eggs:bread", itemId: "eggs", quantity: 2, optionIds: ["bread"] },
    ])
    await expect(page.locator("button.fixed .money")).toHaveText(amount("82.500"))
    await items.last().evaluate((el) => el.scrollIntoView({ block: "center" }))
    const last = await items.last().boundingBox()
    assert.ok(last.y + last.height < (await page.locator("button.fixed").boundingBox()).y)
    assert.equal(isolated.requests.length, 0)
    isolated.assertIsolated()
  })
}
for (const [width, height, language] of [
  [320, 720, "fr"],
  [320, 720, "ar"],
  [375, 820, "en"],
  [375, 820, "fr"],
  [375, 820, "ar"],
  [390, 844, "en"],
  [430, 932, "en"],
  [768, 1024, "fr"],
  [1024, 768, "ar"],
  [1280, 860, "en"],
  [1440, 940, "en"],
]) {
  test("F1 category rail and first screen " + width + " " + language, async ({ isolated }) => {
    const { page, items, rail } = await discovery(isolated, language, width, height)
    await noPageOverflow(page)
    await expect(items.first().getByRole("button").last()).toBeInViewport({ ratio: 1 })
    await expect(items.first().locator("img")).toHaveAttribute("loading", "eager")
    await expect(items.last().locator("img")).toHaveAttribute("loading", "lazy")
    const tabs = rail.getByRole("button")
    await expect(tabs).toHaveCount(7)
    await tabs.first().focus()
    for (let i = 1; i < 7; i++) await page.keyboard.press("Tab")
    await expect(tabs.last()).toBeFocused()
    await page.keyboard.press("Enter")
    await expect(tabs.last()).toHaveAttribute("aria-pressed", "true")
    await expect(items).toHaveCount(2)
    assert.ok(
      await rail.evaluate((el) => {
        const r = el.getBoundingClientRect(),
          t = el.lastElementChild.getBoundingClientRect()
        return t.left >= r.left - 1 && t.right <= r.right + 1
      }),
    )
    await expect(items.first().getByRole("button").first()).toBeDisabled()
    await expect(items.first().getByRole("button").last()).toBeDisabled()
    await tabs.first().press("Enter")
    await expect(items).toHaveCount(9)
    await noPageOverflow(page)
    isolated.assertIsolated()
  })
}
test("F1 combined category, search and dietary recovery", async ({ isolated }) => {
  const { page, items, rail } = await discovery(isolated)
  await page.getByRole("button", { name: "More categories" }).click()
  await expect.poll(() => rail.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0)
  await page.getByRole("button", { name: "Vegetarian", exact: true }).click()
  await expect(items).toHaveCount(2)
  const search = page.getByRole("searchbox", { name: "Search menu" })
  await search.fill("avocado")
  await expect(items).toHaveCount(1)
  await page.getByRole("button", { name: "Clear search", exact: true }).press("Enter")
  await expect(search).toBeFocused()
  await expect(search).toHaveValue("")
  await expect(items).toHaveCount(2)
  await search.fill("avocado")
  await expect(items).toHaveCount(1)
  await rail.getByText("Lunch").click()
  await expect(items).toHaveCount(0)
  await page.getByText("Clear filters").click()
  await expect(items).toHaveCount(9)
  await expect(items.nth(4).locator(".money")).toHaveText("Free")
  await expect(items.nth(4).getByRole("img")).toBeVisible()
  isolated.assertIsolated()
})
test("F1 public and invalid QR cannot add or order", async ({ isolated }) => {
  const { page, items, dialog } = await discovery(isolated, "en", 375, 820, "normal", "/menu?table=" + tokenA)
  await expect(items.first().getByRole("button")).toHaveCount(1)
  await items.nth(3).getByRole("button").click()
  await expect(dialog.getByText("Sold out today")).toBeVisible()
  await expect(dialog.getByRole("button")).toHaveCount(1)
  await page.goto("/t/" + tokenB)
  await expect(page.locator("#menu")).toHaveCount(0)
  assert.equal(isolated.requests.length, 0)
  isolated.assertIsolated()
})
test("F1 single category and upper quantity bound", async ({ isolated }) => {
  const { items, dialog, rail } = await discovery(isolated, "en", 375, 820, "single")
  await expect(rail.getByRole("button")).toHaveCount(2)
  await items.first().getByRole("button").first().click()
  const plus = dialog.getByRole("button").nth(2)
  for (let i = 1; i < 99; i++) await plus.press("Enter")
  await expect(plus).toBeDisabled()
  await expect(dialog.locator("output")).toHaveText("99")
  isolated.assertIsolated()
})
test("F1 failed image and long unbroken name", async ({ isolated }) => {
  const { page, items } = await discovery(isolated, "fr", 320, 720, "stress")
  await expect(items.first().locator(".photo-fallback")).toBeVisible()
  await expect(items.first().locator(".money")).toHaveText("1 000 TND")
  await noPageOverflow(page)
  isolated.assertIsolated()
})
for (const [width, height, scale] of [
  [320, 720, 2],
  [768, 360, 1],
  [375, 820, 1],
]) {
  test("F1 last option and total reachable " + width, async ({ isolated }) => {
    const { page, items, dialog } = await discovery(isolated, "ar", width, height, "long")
    if (scale === 2) await page.evaluate(() => (document.documentElement.style.fontSize = "200%"))
    await noPageOverflow(page)
    await items.first().getByRole("button").first().click()
    const last = dialog.getByRole("checkbox").last()
    await last.check()
    await expect(last).toBeChecked()
    await dialog.evaluate((el) => (el.scrollTop = el.scrollHeight))
    await expect(dialog.getByRole("button").last()).toBeInViewport({ ratio: 1 })
    assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth))
    await noPageOverflow(page)
    isolated.assertIsolated()
  })
}
for (const [state, enabled, message] of [
  ["other", true, "Another device"],
  ["available", false, "Ordering is temporarily unavailable"],
  ["owner", true, null],
  ["paid", false, null],
]) {
  test("F1 menu inspection keeps ordering authority " + state + " " + enabled, async ({ isolated }) => {
    await isolated.context.route("**/api/dine-in/context", (route) =>
      route.fulfill({
        json: {
          state,
          orderingEnabled: enabled,
          paid: state === "paid",
          restart: state === "paid" ? "b".repeat(64) : undefined,
          claim: "a".repeat(64),
        },
      }),
    )
    const { items, page, dialog } = await discovery(
      isolated,
      "en",
      375,
      820,
      "normal",
      "/browser-test/discovery",
    )
    if (message) await expect(page.locator("#menu").getByText(message, { exact: false })).toBeVisible()
    if (state === "paid") {
      await expect(page.locator("button.fixed")).toBeVisible()
      await expect(items.first().getByRole("button")).toHaveCount(1)
    } else if (state === "other") {
      await expect(items.first().getByRole("button")).toHaveCount(1)
      await expect(items.first().getByRole("button", {name:"Add"})).toHaveCount(0)
    } else await expect(items.first().getByRole("button")).toHaveCount(2)
    await items.first().getByRole("button").first().click()
    await expect(dialog).toBeVisible()
    await page.keyboard.press("Escape")
    assert.equal(isolated.requests.length, 0)
    isolated.assertIsolated()
  })
}
test("F1 reserved space survives a slow square image", async ({ isolated }) => {
  const page = await isolated.context.newPage()
  await isolated.context.addCookies([{ name: "fixture-discovery", value: "single", url: baseURL }])
  await page.setViewportSize({ width: 375, height: 820 })
  let release
  const ready = new Promise((resolve) => {
    release = resolve
  })
  let requests = 0
  await page.route("**/api/images/*", async (route) => {
    requests++
    await ready
    await route.fulfill({
      contentType: "image/png",
      body: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2uoAAAAASUVORK5CYII=",
        "base64",
      ),
    })
  })
  await page.goto("/t/" + tokenA, { waitUntil: "domcontentloaded" })
  await expect(page.getByRole("button", { name: "Add Shakshuka" })).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  const image = page.locator("#menu article img")
  const initial = await image.boundingBox()
  release()
  await image.evaluate((img) => img.decode())
  assert.deepEqual(await image.boundingBox(), initial)
  assert.equal(requests, 1)
  isolated.assertIsolated()
})

async function categoryVisible(button) {
  return button.evaluate((el) => {
    const rail = el.parentElement.getBoundingClientRect()
    const rect = el.getBoundingClientRect()
    return rect.left >= rail.left - 1 && rect.right <= rail.right + 1
  })
}

for (const [lang, width, clear, more, back] of [
  ["en", 375, "Clear filters", "More categories", "Back to first category"],
  ["fr", 320, "Effacer les filtres", "Autres catégories", "Retour à la première catégorie"],
  ["ar", 320, "مسح التصفية", "المزيد من الفئات", "العودة إلى الفئة الأولى"],
  ["ar", 375, "مسح التصفية", "المزيد من الفئات", "العودة إلى الفئة الأولى"],
]) {
  for (const keyboard of [true, false]) {
    test(`F1-R1 clear hidden category in ${lang} ${width} via ${keyboard ? "keyboard" : "pointer"}`, async ({
      isolated,
    }) => {
      const { page, rail, items } = await discovery(isolated, lang, width, width === 320 ? 720 : 820)
      const tabs = rail.getByRole("button")
      const first = tabs.first()
      const last = tabs.last()
      const search = page.getByRole("searchbox")
      const diet = page.locator("#menu button[aria-pressed]").last()
      const reset = page.getByRole("button", { name: clear, exact: true })
      const next = page.getByRole("button", { name: more, exact: true })
      const previous = page.getByRole("button", { name: back, exact: true })
      const tab = () => page.keyboard.press("Tab")
      const enter = () => page.keyboard.press("Enter")
      const reachLast = async () => {
        await expect(first).toBeFocused()
        for (let i = 1; i < 7; i++) await tab()
        await expect(last).toBeFocused()
        await expect.poll(() => categoryVisible(last)).toBe(true)
      }
      for (const manual of [false, true]) {
        if (keyboard) {
          if (!manual) await first.focus()
          await reachLast()
          if (!manual) await enter()
          await tab()
        } else {
          for (let i = 0; i < 5 && !(await categoryVisible(last)); i++) await next.click()
          if (!manual) await last.click()
        }
        await expect(previous).toBeVisible()
        await expect(manual ? first : last).toHaveAttribute("aria-pressed", "true")
        await expect(items).toHaveCount(manual ? 9 : 2)
        await expect(first).not.toBeInViewport()
        if (keyboard) {
          await tab()
          await expect(search).toBeFocused()
          await page.keyboard.type("zzzz")
          await tab()
          const clearQuery = { en: "Clear search", fr: "Effacer la recherche", ar: "مسح البحث" }
          await expect(page.getByRole("button", { name: clearQuery[lang], exact: true })).toBeFocused()
          await tab()
          await expect(diet).toBeFocused()
          await enter()
          await tab()
          await expect(reset).toBeFocused()
        } else {
          await search.fill("zzzz")
          await diet.click()
        }
        await expect(diet).toHaveAttribute("aria-pressed", "true")
        await expect(items).toHaveCount(0)
        assert.equal(await categoryVisible(first), false)
        const y = await page.evaluate(() => scrollY)
        if (keyboard) await enter()
        else await reset.click()
        await expect(items).toHaveCount(9)
        await expect(first).toHaveAttribute("aria-pressed", "true")
        await expect(search).toHaveValue("")
        await expect(diet).toHaveAttribute("aria-pressed", "false")
        await expect(first).toBeFocused()
        await expect(first).toBeInViewport({ ratio: 1 })
        assert.ok(await categoryVisible(first))
        await expect(next).toBeVisible()
        assert.equal(await page.evaluate(() => scrollY), y)
        await noPageOverflow(page)
      }
      await reachLast()
      await previous.click()
      await expect.poll(() => categoryVisible(first)).toBe(true)
      isolated.assertIsolated()
    })
  }
}

test("F1-R1 focused categories survive resize and language changes", async ({ isolated }) => {
  const { page, rail } = await discovery(isolated, "en", 768, 820)
  const last = rail.getByRole("button").last()
  await last.focus()
  await page.setViewportSize({ width: 320, height: 720 })
  await expect.poll(() => categoryVisible(last)).toBe(true)
  for (const lang of ["ar", "fr"]) {
    await page.getByRole("combobox").selectOption(lang)
    await expect(page.locator("html")).toHaveAttribute("lang", lang)
    await expect(last).toBeFocused()
    await expect.poll(() => categoryVisible(last)).toBe(true)
    await noPageOverflow(page)
  }
  isolated.assertIsolated()
})

test("F1-R1 quick Add counts activations and configured Add submits once", async ({ isolated }) => {
  const { page, items, dialog } = await discovery(isolated)
  const key = "tabletap:dine-in-cart:visit:" + (await scopedId(page, tokenA))
  const cart = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key) || "[]"), key)
  const toast = items.nth(1).getByRole("button").last()
  const line = (quantity) => ({ key: "toast:", itemId: "toast", optionIds: [], quantity })
  await toast.click()
  await expect.poll(cart).toEqual([line(1)])
  await toast.press("Enter")
  await expect.poll(cart).toEqual([line(2)])
  await toast.click()
  await toast.click()
  await expect.poll(cart).toEqual([line(4)])
  const rapid = (button) =>
    button.evaluate((el) => {
      el.click()
      el.click()
    })
  await rapid(toast)
  await expect.poll(cart).toEqual([line(6)])
  await items.first().getByRole("button").last().click()
  await dialog.getByRole("checkbox").first().check()
  await rapid(dialog.getByRole("button").last())
  await expect
    .poll(cart)
    .toEqual([line(6), { key: "eggs:egg", itemId: "eggs", optionIds: ["egg"], quantity: 1 }])
  assert.equal(isolated.requests.length, 0)
  isolated.assertIsolated()
})

const cartDish = (itemId, quantity = 1, optionIds = []) => ({
  itemId,
  quantity,
  optionIds,
  key: itemId + ":" + optionIds.join(","),
})
const pair = [cartDish("eggs", 4, ["bread", "egg"]), cartDish("eggs", 2, ["bread"])]
const cartReceipt = { orderId: firstOrderId, trackingToken, status: "pending", createdAt: 1800000000000 }
async function cartFixture(
  isolated,
  lines = pair,
  { lang = "en", width = 375, height = 820, state = "available", enabled = true, mode = "normal" } = {},
) {
  const access = { state, orderingEnabled: enabled, claim: "a".repeat(64) }
  await isolated.context.route("**/api/dine-in/context", (r) => r.fulfill({ json: access }))
  const { page, dialog } = await discovery(isolated, lang, width, height, mode, "/browser-test/discovery")
  const key = "tabletap:dine-in-cart:visit:" + (await scopedId(page, tokenA))
  await page.evaluate(([key, lines]) => localStorage.setItem(key, JSON.stringify(lines)), [key, lines])
  await page.reload()
  const trigger = page.locator("header button").first()
  const open = async () => {
    await expect(trigger).toContainText(String(lines.reduce((n, l) => n + l.quantity, 0)))
    await trigger.click()
    await expect(dialog).toBeVisible()
  }
  await open()
  const submit = dialog.getByRole("button", { name: "Place dine-in order" })
  const retry = dialog.getByRole("button", { name: "Retry the same order" })
  const cart = () => page.evaluate((key) => {
    const saved = JSON.parse(localStorage.getItem(key))
    return saved.items ?? saved
  }, key)
  return { page, dialog, trigger, submit, retry, cart, access, open }
}
for (const stage of ["pending", "confirmed", "preparing", "completed"]) {
  test("Scenario 6 cake after coffee at " + stage, { tag: "@workflow" }, async ({ isolated }) => {
    const { page, dialog, access, cart, submit } = await cartFixture(isolated, [cartDish("coffee")])
    const posts = []
    await page.route("**/api/dine-in/orders", async route => {
      const request = route.request()
      posts.push({ key: request.headers()["idempotency-key"], ...request.postDataJSON() })
      if (posts.length === 1) {
        access.state = "owner"
        access.claim = "b".repeat(64)
        access.session = {
          page: 0, count: 1, requested: false,
          accepted: stage === "pending" ? 0 : 6500, pending: stage === "pending" ? 6500 : 0,
          rounds: [{
            number: 1, time: cartReceipt.createdAt, status: stage, total: 6500, trackingOrderId: firstOrderId,
            items: [{ name: "Iced latte", quantity: 1, total: 6500, unit: 6500, options: [] }],
          }],
        }
      }
      await route.fulfill({ status: 201, json: { ...cartReceipt, orderId: posts.length === 1 ? firstOrderId : secondOrderId } })
    })
    await submit.click()
    // The owner context inserts navigation above both receipt actions.
    // Let it arrive before clicking either target. Preparing tests early reload.
    if (stage !== "preparing")
      await expect(dialog.getByRole("button", { name: "Orders", exact: true })).toBeVisible()
    if (stage === "confirmed") {
      await dialog.getByRole("button", { name: "I saved the tracking link" }).click()
      await expect(dialog.getByText(/Retry details were removed/)).toBeVisible()
      await page.reload()
    } else if (stage === "preparing") {
      await expect(dialog.getByRole("heading", {name:"Order received"})).toBeVisible()
      await page.reload()
    } else {
      await dialog.getByRole("button", { name: "Order something else" }).click()
    }
    await expect(dialog).toBeHidden()
    await page.locator("nav.fixed").getByRole("button", { name: "Orders", exact: true }).click()
    await expect(dialog.getByRole("link", { name: "Track this order" })).toHaveAttribute("href", "/track/" + firstOrderId)
    await page.keyboard.press("Escape")
    await expect(dialog).toBeHidden()
    const addCake = page.locator("#menu article").filter({ hasText: "Orange cake" })
      .getByRole("button", { name: "Add Orange cake", exact: true })
    // Avoid a moving pointer target while WebKit restores scroll after the drawer closes.
    await addCake.evaluate(button => button.scrollIntoView({ behavior: "instant", block: "center" }))
    await addCake.click()
    await expect.poll(cart).toEqual([cartDish("dessert")])
    await page.reload()
    const draft = page.locator("nav.fixed button").first()
    await expect(draft).toContainText("(1)")
    await draft.click()
    await expect(dialog.locator("article")).toHaveCount(1)
    await expect(dialog.locator("article")).toContainText("Orange cake")
    await expect(dialog).toContainText("7.500")
    if (stage === "pending") await workflowShot(page, "cake")
    await submit.click()
    await expect(dialog.getByRole("heading", { name: "Order received", exact: true })).toBeVisible()
    assert.deepEqual(posts.map(p => p.items), [
      [{ ...item, productId: "coffee" }], [{ ...item, productId: "dessert" }],
    ])
    assert.ok(posts.every(p => p.key && p.tableToken === tokenA))
    assert.notEqual(posts[0].key, posts[1].key)
    assert.ok(posts[0].claim === "a".repeat(64) && posts[1].claim === access.claim)
    isolated.assertIsolated()
  })
}

test("F2 rapid updates affect only the chosen configuration and submit exact lines", async ({ isolated }) => {
  const { page, dialog, cart, submit } = await cartFixture(isolated)
  const rows = dialog.locator("article"),
    first = rows.first(),
    second = rows.nth(1)
  await expect(first.locator(".money").first()).toHaveText("57 TND")
  await expect(second).toContainText("25.500")
  await expect(dialog).toContainText("82.500")
  const change = (line, name) => line.getByRole("button", { name })
  await change(first, /Increase/).evaluate((b) => {
    b.click()
    b.click()
  })
  await expect(first.locator("output")).toHaveText("6", { timeout: 2000 })
  await change(second, /Decrease/).click()
  await expect(second).toContainText("12.750")
  await expect(dialog).toContainText("98.250")
  await change(first, /Remove/).click()
  await expect(rows).toHaveCount(1)
  await expect.poll(cart).toEqual([cartDish("eggs", 1, ["bread"])])
  const sent = []
  await page.route("**/api/dine-in/orders", (r) => {
    sent.push(r.request().postDataJSON().items)
    return r.fulfill({ json: cartReceipt })
  })
  await submit.click()
  await expect(dialog.getByRole("heading", { name: "Order received", exact: true })).toBeVisible()
  assert.deepEqual(sent, [[{ productId: "eggs", optionIds: ["bread"], quantity: 1 }]])
  isolated.assertIsolated()
})
test("F2 first send stays distinct from recovery and tracking actions cannot acknowledge", async ({
  isolated,
}) => {
  const { page, dialog, submit } = await cartFixture(isolated)
  let release
  const gate = new Promise((resolve) => (release = resolve))
  const sent = []
  await page.route("**/api/dine-in/orders", async (r) => {
    sent.push(r.request().postDataJSON().items)
    await gate
    await r.fulfill({ status: 201, json: cartReceipt })
  })
  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", { value: undefined })
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async () => {
          throw new Error("denied")
        },
      },
    })
  })
  await submit.press("Enter")
  await expect.poll(() => sent.length).toBe(1)
  await expect(dialog.getByRole("heading", { name: /Submitting/ })).toBeFocused()
  await expect(dialog.getByText(/previous submission|retry/i)).toHaveCount(0)
  await expect(dialog.getByRole("button", { name: /Place dine|Retry/ })).toHaveCount(0)
  assert.deepEqual(sent, [
    pair.map(({ itemId, quantity, optionIds }) => ({ productId: itemId, quantity, optionIds })),
  ])
  release()
  await expect(dialog.getByRole("heading", { name: "Order received" })).toBeFocused()
  await expect(dialog.getByText(/Waiting for the restaurant/)).toBeVisible()
  await expect(dialog.getByRole("button", { name: /Share tracking/ })).toHaveCount(0)
  const link = dialog.getByRole("link", { name: "Track this order" })
  const validLink = async () =>
    assert.ok((await link.getAttribute("href")) === "/track/" + firstOrderId + "#" + trackingToken)
  await validLink()
  await dialog.getByRole("button", { name: /Copy tracking/ }).click()
  await expect(dialog.getByText(/Could not copy/)).toBeVisible()
  assert.equal((await readPrimary(page, tokenA)).state, "pending")
  await page.evaluate(() => {
    const set = Storage.prototype.setItem
    Storage.prototype.setItem = function (k, v) {
      if (k.startsWith("tabletap:dine-in-pending:") && JSON.parse(v).state === "completed") {
        Storage.prototype.setItem = set
        throw new DOMException("blocked", "QuotaExceededError")
      }
      return set.call(this, k, v)
    }
  })
  const ack = dialog.getByRole("button", { name: "I saved the tracking link" })
  await ack.click()
  await expect(dialog.getByRole("alert")).toContainText("couldn’t record")
  await validLink()
  await ack.click()
  await expect(dialog.getByText(/Retry details were removed/)).toBeVisible()
  await validLink()
  assert.equal((await readPrimary(page, tokenA)).state, "completed")
  assert.equal(sent.length, 1)
  isolated.assertIsolated()
})

test("F2 lost receipt survives dismissal, reload and paused intake until exact explicit retry", { tag: "@workflow" }, async ({
  isolated,
}) => {
  const { page, dialog, submit, trigger, retry, access, open } = await cartFixture(isolated)
  await workflowShot(page, "checkout");
  const commands = []
  const receipts = new Map()
  let release
  const gate = new Promise((resolve) => (release = resolve))
  await page.route("**/api/dine-in/orders", async (r) => {
    const key = r.request().headers()["idempotency-key"]
    commands.push({ key, body: r.request().postData() })
    if (!receipts.has(key)) receipts.set(key, cartReceipt)
    if (commands.length === 1) return r.abort()
    await gate
    await r.fulfill({ json: receipts.get(key) })
  })
  await submit.click()
  await expect(dialog.getByRole("alert")).toContainText("couldn’t confirm")
  await page.keyboard.press("Escape")
  await expect(dialog).toBeHidden()
  await trigger.click()
  await expect(retry).toBeEnabled()
  access.orderingEnabled = false
  await page.reload()
  // The server renders an empty bag before the saved cart and handlers return.
  // Require the same restored quantity and open dialog as on first entry.
  await open()
  await expect(dialog.getByText(/previous submission/)).toBeVisible()
  await expect(dialog.getByText(/Ordering is temporarily unavailable/)).toBeVisible()
  await expect(dialog.locator("textarea,article,[data-cart-total]")).toHaveCount(0)
  assert.equal(commands.length, 1)
  await retry.click()
  await expect(dialog.getByRole("heading", { name: /Retrying/ })).toBeFocused()
  await expect.poll(() => commands.length).toBe(2)
  assert.ok(
    commands.length === 2 &&
      commands[0].key &&
      commands[0].key === commands[1].key &&
      commands[0].body === commands[1].body,
  )
  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", {
      value: async ({ url }) => {
        window.shared = url
      },
    })
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (url) => {
          window.copied = url
        },
      },
    })
  })
  release()
  await expect(dialog.getByRole("heading", { name: "Order received" })).toBeVisible()
  await dialog.getByRole("button", { name: /Copy tracking/ }).click()
  await expect(dialog.getByText("Private link copied.")).toBeVisible()
  await dialog.getByRole("button", { name: /Share tracking/ }).click()
  await expect(dialog.getByText(/Sharing finished/)).toBeVisible()
  assert.ok(
    await page.evaluate(
      () =>
        window.shared === window.copied &&
        window.shared === document.querySelector('a[href^="/track/"]').href,
    ),
  )
  assert.equal((await readPrimary(page, tokenA)).state, "pending")
  assert.equal(receipts.size, 1)
  assert.equal(commands.length, 2)
  access.orderingEnabled = true
  await page.reload()
  await expect.poll(() => readPrimary(page, tokenA)).toBeNull()
  assert.equal(commands.length, 2)
  isolated.assertIsolated()
})

test("F2 removed product, sold out and missing option block checkout without losing another dish", { tag: "@workflow" }, async ({
  isolated,
}) => {
  const { dialog, submit, cart } = await cartFixture(isolated, [
    cartDish("missing"),
    cartDish("cake"),
    cartDish("eggs", 1, ["removed"]),
    cartDish("toast"),
  ])
  await expect(dialog.getByText(/no longer available/)).toHaveCount(2)
  await expect(dialog.getByText(/option selection/)).toBeVisible()
  await expect(dialog.locator("[data-cart-total]")).toHaveCount(0)
  for (let count = 4; count > 1; count--) {
    await expect(submit).toBeDisabled()
    await dialog
      .getByRole("button", { name: /Remove ·/ })
      .first()
      .click()
    await expect(dialog.locator("article")).toHaveCount(count - 1)
  }
  await expect(submit).toBeEnabled()
  await expect(dialog.locator("[data-cart-total]")).toContainText("10.500")
  assert.deepEqual(await cart(), [cartDish("toast")])
  isolated.assertIsolated()
})
for (const failures of [1, 2]) test("refused draft survives cleanup failures x" + failures, async ({ isolated }) => {
  const { page, dialog, submit } = await cartFixture(isolated)
  await page.route("**/api/dine-in/orders", route => route.fulfill({status:400,json:{code:"invalid_selection"}}))
  await page.evaluate(remaining => {
    const remove = Storage.prototype.removeItem
    Storage.prototype.removeItem = function(key) {
      if (key.startsWith("tabletap:dine-in-pending:v2:")) {
        if (--remaining === 0) Storage.prototype.removeItem = remove
        window.interruptedCleanup = true
        throw new DOMException("Transient removal failure", "UnknownError")
      }
      return remove.call(this,key)
    }
  }, failures)
  const name = dialog.getByLabel(/Your name/i)
  const notes = dialog.getByLabel(/Anything we should know/i)
  await name.fill("Guest")
  await notes.fill("No onions")
  await submit.click()
  await expect(dialog.getByText(/A dish or option may no longer be available/)).toBeVisible()
  assert.equal(await page.evaluate(() => window.interruptedCleanup), true)
  if (failures === 2) {
    const check = dialog.getByRole("button", {name:"Check saved attempt again"})
    await expect(check).toBeVisible()
    await expect(submit).toHaveCount(0)
    await check.click()
    await expect(check).toHaveCount(0)
    await expect(dialog.getByText(/A dish or option may no longer be available/)).toBeVisible()
  }
  await expect(name).toHaveValue("Guest")
  await expect(notes).toHaveValue("No onions")
  await expect(submit).toBeEnabled()
  isolated.assertIsolated()
})

test("F2 a refused order stays editable and refresh preserves guest fields", async ({
  isolated,
}) => {
  const { dialog, page, submit, trigger, retry, cart } = await cartFixture(isolated, [pair[1]])
  await expect(dialog).toContainText("25.500")
  const menu = async (value) => {
    await isolated.context.addCookies([{ name: "fixture-discovery", value, url: baseURL }])
    await page.reload()
    await trigger.click()
  }
  await menu("repriced")
  await expect(dialog.getByText("House bread")).toBeVisible()
  await expect(dialog.locator("[data-cart-total]")).toContainText("27.800")
  const sent = []
  await page.route("**/api/dine-in/orders", (r) => {
    sent.push(r.request().postData())
    return r.fulfill({
      status: sent.length === 1 ? 409 : 400,
      json: { code: sent.length === 1 ? "catalog_not_reviewed" : "invalid_request" },
    })
  })
  const name = dialog.getByLabel(/Your name/i)
  const notes = dialog.getByLabel(/Anything we should know/i)
  await name.fill("Guest")
  await notes.fill("No onions")
  await submit.click()
  await expect(dialog.getByText(/menu is not ready/)).toBeVisible()
  await page.route("**/api/catalog", route => route.fulfill({json: discoveryCatalog("normal")}))
  await dialog.getByRole("button", { name: /Refresh menu/ }).click()
  await expect(dialog.getByText("Olive bread")).toBeVisible()
  await expect(dialog.locator("[data-cart-total]")).toContainText("25.500")
  await expect(name).toHaveValue("Guest")
  await expect(notes).toHaveValue("No onions")
  assert.equal(sent.length, 1)
  await expect(retry).toHaveCount(0)
  await submit.click()
  await expect(dialog.getByText(/A dish or option may no longer be available/)).toBeVisible()
  await expect(submit).toBeEnabled()
  assert.ok(sent.length === 2 && sent[0] === sent[1])
  assert.deepEqual(await cart(), [pair[1]])
  isolated.assertIsolated()
})
for (const [status, code, message, blocked] of [
  [429, "rate_limited", "Too many attempts", false],
  [500, "unexpected", "Receipt is uncertain", false],
  [404, "invalid_table_context", "no longer active", true],
  [409, "idempotency_conflict", "doesn’t match", true],
]) {
  test("F2 retained attempt after " + status, async ({ isolated }) => {
    const { page, dialog, submit, retry } = await cartFixture(isolated)
    let count = 0
    await page.route("**/api/dine-in/orders", (r) => {
      count++
      return r.fulfill({ status, json: { code } })
    })
    await submit.click()
    await expect(dialog.getByRole("alert")).toContainText(message)
    if (blocked) await expect(retry).toBeDisabled()
    else await expect(retry).toBeEnabled()
    await expect(dialog.getByRole("button", { name: /Abandon/ })).toHaveCount(status === 409 ? 1 : 0)
    await expect(dialog.locator("textarea")).toHaveCount(0)
    assert.equal(count, 1)
    isolated.assertIsolated()
  })
}
for (const [lang, width, height, mode] of [
  ["fr", 320, 720, "stress"],
  ["ar", 320, 720, "long"],
  ["en", 375, 820, "normal"],
  ["ar", 844, 390, "long"],
]) {
  test("F2 fields, keyboard and scroll clearance " + lang + width, async ({ isolated }) => {
    const lines = [
      cartDish("eggs", 99, mode === "long" ? ["extra-1"] : ["bread"]),
      ...["salad", "coffee", "water", "tea", "dessert"].map((id) => cartDish(id)),
    ]
    if (mode === "stress") lines.unshift(cartDish("long", 99))
    const { page, dialog, trigger } = await cartFixture(isolated, lines, { lang, width, height, mode })
    await expect(dialog).toHaveAccessibleDescription(/5/)
    const footer = dialog.locator("footer")
    const notes = dialog.locator("textarea")
    await expect(dialog.locator("article").first().locator("button").nth(1)).toBeDisabled()
    await expect(dialog.locator("article").first().locator("button").first()).toHaveAccessibleName(/· .+/)
    await footer.evaluate((el) => (el.style.paddingBottom = "48px"))
    await dialog.locator("input").fill("ضيف · A")
    await notes.fill("A".repeat(490))
    await notes.press("End")
    await notes.press("Enter")
    await expect(notes).toBeFocused()
    await dialog.evaluate((el) => (el.scrollTop = el.scrollHeight))
    await expect
      .poll(() =>
        notes.evaluate(
          (n) =>
            n.getBoundingClientRect().bottom <=
            n.closest("[role=dialog]").querySelector("footer").getBoundingClientRect().top,
        ),
      )
      .toBe(true)
    const last = dialog.locator("article").last()
    await last.locator("button").last().focus()
    await last.evaluate((el) => el.scrollIntoView({ block: "center" }))
    await expect
      .poll(() =>
        last.evaluate((el) => {
          const r = el.getBoundingClientRect()
          const modal = el.closest("[role=dialog]")
          return (
            r.top >= modal.querySelector("header").getBoundingClientRect().bottom &&
            r.bottom <= Math.min(innerHeight, modal.querySelector("footer").getBoundingClientRect().top)
          )
        }),
      )
      .toBe(true)
    await page.keyboard.press("Escape")
    await expect(dialog).toBeHidden()
    await expect(trigger).toBeFocused()
    await trigger.press("Enter")
    await expect(notes).toHaveValue("A".repeat(490) + "\n")
    for (const size of [16, 32]) {
      await page.evaluate((px) => (document.documentElement.style.fontSize = px + "px"), size)
      await expect
        .poll(() =>
          dialog.evaluate((d) =>
            Math.max(document.documentElement.scrollWidth - innerWidth, d.scrollWidth - d.clientWidth),
          ),
        )
        .toBe(0)
      if (size === 32 || height < 660) await expect(footer).toHaveCSS("position", "static")
    }
    isolated.assertIsolated()
  })
}

for (const variant of [
  "place identical",
  "place different",
  "replacement",
  "same body new key",
  "same key changed body",
  "empty",
  "completed",
  "terminal",
  "exact",
]) {
  test("F2 review held lock " + variant, async ({ isolated }) => {
    const holder = await newPage(isolated)
    const x = pendingRecord(tokenA, Buffer.alloc(32, 2).toString("base64url"))
    const y = pendingRecord(tokenA, Buffer.alloc(32, 3).toString("base64url"))
    y.payloadJson = JSON.stringify({ tableToken: tokenA, items: [{ ...item, quantity: 3 }], claim: "a".repeat(64) })
    const place = variant.startsWith("place")
    if (!place) await seedRecords(holder, tokenA, x, null)
    const page = await newPage(isolated)
    await openCheckout(page, { addItem: place })
    const retry = page.getByRole("button", { name: "Retry the same order" })
    const action = place ? page.getByRole("button", { name: "Place dine-in order" }) : retry
    await expect(action).toBeEnabled()
    const release = await waitUntilLockHeld(holder, tokenA)
    await observeQueuedExclusiveTableLock(page, tokenA)
    try {
      if (variant === "exact")
        await action.evaluate((b) => {
          b.click()
          b.click()
        })
      else await action.click()
      await page.evaluate(() => window.__waitForQueuedTableLock())
      const slot = {
        "place identical": x,
        "place different": y,
        replacement: y,
        "same body new key": { ...x, idempotencyKey: y.idempotencyKey },
        "same key changed body": { ...y, idempotencyKey: x.idempotencyKey },
        empty: null,
        completed: { version: 2, state: "completed", orderId: firstOrderId },
        terminal: { ...x, state: "terminal-conflict" },
        exact: x,
      }[variant]
      await seedRecords(holder, tokenA, slot, null)
      assert.equal(isolated.requests.length, 0)
    } finally {
      await release()
    }
    await assertLockReleased(page, tokenA)
    assert.equal(isolated.requests.length, variant === "exact" ? 1 : 0)
    if (variant === "exact") {
      assert.ok(isolated.requests[0].key === x.idempotencyKey && isolated.requests[0].body === x.payloadJson)
      await expect(page.getByRole("heading", { name: "Order received" })).toBeVisible()
    } else if (["completed", "empty", "terminal"].includes(variant)) {
      await expect(page.getByTestId("pending-state")).toHaveText(
        { completed: "completed", empty: "unknown", terminal: "terminal-conflict" }[variant],
      )
      await expect(
        page
          .getByRole("button", { name: /Retry the same order|Place dine-in order/ })
          .and(page.locator(":enabled")),
      ).toHaveCount(0)
    } else {
      await expect(retry).toBeEnabled()
      await expect(
        page.getByText(variant === "place identical" || variant === "same body new key" ? "1 ×" : "3 ×"),
      ).toBeVisible()
      await retry.click()
      await expect.poll(() => isolated.requests.length).toBe(1)
      const original =
        variant === "place identical"
          ? x
          : variant === "same body new key"
            ? { ...x, idempotencyKey: y.idempotencyKey }
            : y
      assert.ok(
        isolated.requests[0].key === (variant === "same key changed body" ? x : original).idempotencyKey &&
          isolated.requests[0].body === original.payloadJson,
      )
    }
    isolated.assertIsolated()
  })
}

async function blockCartWrites(page) {
  await page.evaluate(() => {
    const original = Storage.prototype.setItem
    window.blockedWrites = 0
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith("tabletap:dine-in-cart:") && !window.allowCart) {
        window.blockedWrites++
        throw new DOMException("test", "QuotaExceededError")
      }
      return original.call(this, key, value)
    }
  })
}

test("F2 review failed writes retain rapid steps and require saved cart before placement", async ({
  isolated,
}) => {
  const { dialog, page, cart, submit } = await cartFixture(isolated, [cartDish("toast", 9)])
  const plus = dialog.getByRole("button", { name: /Increase/ })
  const value = dialog.locator("output")
  await blockCartWrites(page)
  await plus.click()
  await expect(value).toHaveText("10")
  await plus.click()
  await expect(value).toHaveText("11", { timeout: 2000 })
  await plus.evaluate((b) => {
    b.click()
    b.click()
  })
  await expect(value).toHaveText("13")
  await dialog.getByRole("button", { name: /Decrease/ }).click()
  await expect(value).toHaveText("12")
  await expect(submit).toBeDisabled()
  assert.equal((await cart())[0].quantity, 9)
  assert.equal(await page.evaluate(() => window.blockedWrites), 5)
  await page.evaluate(() => (window.allowCart = true))
  await dialog.getByRole("button", { name: "Save cart" }).click()
  await expect(submit).toBeEnabled()
  assert.equal((await cart())[0].quantity, 12)
  const sent = []
  await page.route("**/api/dine-in/orders", (r) => {
    sent.push(r.request().postDataJSON().items[0].quantity)
    return r.fulfill({ json: cartReceipt })
  })
  await submit.evaluate((b) => {
    b.click()
    b.click()
  })
  await expect(dialog.getByRole("heading", { name: "Order received" })).toBeVisible()
  await assertLockReleased(page, tokenA)
  assert.deepEqual(sent, [12])
  isolated.assertIsolated()
})

test("F2 review completed marker allows explicit access check after failure", async ({ isolated }) => {
  const token = "D".repeat(43)
  const methods = []
  let state = "error"
  await isolated.context.route("**/api/dine-in/context", (r) => {
    methods.push(r.request().method())
    return state === "error"
      ? r.fulfill({ status: 503, json: {} })
      : r.fulfill({ json: { state, orderingEnabled: true } })
  })
  const page = await newPage(isolated, token)
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.setViewportSize({ width: 375, height: 820 })
  await page.clock.install()
  await seedRecords(page, token, { version: 2, state: "completed", orderId: firstOrderId }, null)
  await page.reload()
  await openCheckout(page)
  const check = page.getByRole("button", { name: "Check ordering access" })
  await expect(page.getByText(/acknowledged in another tab/)).toBeVisible()
  await expect(check).toHaveCount(1, { timeout: 2000 })
  const initial = methods.length
  await check.click()
  await expect.poll(() => methods.length).toBe(initial + 1)
  await expect(check).toBeEnabled()
  await expect(page.getByText(/Orders and bill are temporarily unavailable/)).toBeVisible()
  state = "other"
  await check.click()
  await expect(page.getByText(/Another device/)).toBeVisible()
  await expect(page.getByRole("button", { name: /Place dine|Retry the same|Order something/ })).toHaveCount(0)
  await expect(page.getByText(/acknowledged in another tab/)).toBeVisible()
  state = "available"
  await check.click()
  await expect(check).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Order something else" })).toBeVisible()
  assert.deepEqual(methods, Array(initial + 3).fill("POST"))
  assert.equal(isolated.requests.length, 0)
  isolated.assertIsolated()
})

for (const lang of ["en", "fr", "ar"]) {
  test("F2 review distinguish missing lines " + lang, async ({ isolated }) => {
    const lines = [
      cartDish("gone"),
      cartDish("gone", 2, ["extra"]),
      cartDish("lost"),
      cartDish("eggs", 1, ["missing"]),
    ]
    const { page, dialog, cart } = await cartFixture(isolated, lines, {
      lang,
      width: lang === "en" ? 375 : 320,
      height: 820,
    })
    const rows = dialog.locator("article")
    const labels = await rows.evaluateAll((list) => list.map((r) => r.ariaLabel))
    assert.equal(new Set(labels).size, 4)
    for (let i = 0; i < 4; i++) {
      const row = rows.nth(i)
      await expect(row.getByRole("heading")).toContainText(labels[i])
      for (const button of await row.getByRole("button").all())
        assert.ok((await button.getAttribute("aria-label")).includes(labels[i]))
    }
    await expect(dialog).not.toContainText(/gone|lost|missing/)
    await page.evaluate(() => (document.documentElement.style.fontSize = "32px"))
    await expect.poll(() => dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
    await rows.nth(1).getByRole("button").last().click()
    await expect.poll(cart).toEqual([lines[0], lines[2], lines[3]])
    isolated.assertIsolated()
  })
  test("F2 review keyboard through long cart " + lang, async ({ isolated }) => {
    const { page, dialog, trigger } = await cartFixture(
      isolated,
      ["salad", "toast", "coffee", "water", "tea", "dessert"].map((id) => cartDish(id)),
      { lang, width: 320, height: 720 },
    )
    const focusable = dialog.locator("button:enabled,input,textarea")
    const count = await focusable.count()
    async function step(index, reverse = false) {
      await page.keyboard.press(reverse ? "Shift+Tab" : "Tab")
      const control = focusable.nth(index)
      await expect(control).toBeFocused({ timeout: 1500 })
      const clearance = await control.evaluate((el) => {
        const d = el.closest("[role=dialog]"),
          header = d.querySelector("header"),
          footer = d.querySelector("footer")
        const rect = (n) => n.getBoundingClientRect()
        const top = header.contains(el) ? rect(d).top : rect(header).bottom
        const bottom = footer.contains(el) ? rect(d).bottom : rect(footer).top
        return [rect(el).top - top, bottom - rect(el).bottom]
      })
      assert.ok(Math.min(...clearance) >= -1, JSON.stringify({ index, clearance, reverse }))
    }
    for (let i = 0; i < count; i++) await step(i)
    for (let i = count - 2; i >= 0; i--) await step(i, true)
    await step(count - 1, true)
    await step(0)
    await page.keyboard.press("Escape")
    await expect(trigger).toBeFocused()
    isolated.assertIsolated()
  })
}
for (const [lang, notice] of [
  ["en", "Clearing browser data can remove"],
  ["fr", "Effacer ses données"],
  ["ar", "قد يؤدي مسح بيانات"],
]) {
  test("F2 review private saved order " + lang, async ({ isolated }) => {
    const { page, dialog, trigger } = await cartFixture(isolated, pair, {
      lang,
      width: lang === "fr" ? 320 : 375,
    })
    const sent = []
    let release
    const held = new Promise((r) => (release = r))
    await page.route("**/api/dine-in/orders", async (r) => {
      const req = r.request()
      sent.push({ key: req.headers()["idempotency-key"], body: req.postData() })
      if (sent.length === 1) {
        await held
        return r.abort()
      }
      await r.fulfill({ json: cartReceipt })
    })
    await dialog.locator("input").fill("PrivateFixture")
    await dialog.locator("textarea").fill("HiddenFixture")
    await dialog.locator("footer button").click()
    await expect.poll(() => sent.length).toBe(1)
    const disclosure = dialog.getByText(notice)
    await expect(disclosure).toHaveCount(0)
    await expect(dialog.locator("[aria-busy=true]")).toBeVisible()
    release()
    for (const reload of [false, true]) {
      if (reload) {
        await page.reload()
        await trigger.click()
      }
      await expect(disclosure).toHaveCount(1)
      await expect(dialog.locator('section [role="status"],section [role="alert"]')).toHaveCount(1)
      await expect(dialog).not.toContainText(/PrivateFixture|HiddenFixture/)
      await expect(dialog.locator("input,textarea")).toHaveCount(0)
      assert.equal(sent.length, 1)
    }
    await dialog
      .getByRole("button", {
        name: /Retry the same order|Réessayer la même commande|إعادة المحاولة بنفس الطلب/,
      })
      .click()
    await expect(dialog.getByRole("link")).toBeVisible()
    await expect(disclosure).toHaveCount(0)
    assert.ok(
      sent.length === 2 && sent[0].key && sent[0].key === sent[1].key && sent[0].body === sent[1].body,
    )
    isolated.assertIsolated()
  })
}

// Demonstrate contention at the actual read-modify-write boundary. A pair
// of concurrent Playwright clicks alone does not prove both handlers ran.
async function queuedCartEdits(holder, actions) {
  const name = "tabletap:dine-in-submit:" + await scopedId(holder, tokenA)
  const release = await waitUntilLockHeld(holder, tokenA)
  try {
    await Promise.all(actions.map(button => button.click()))
    await expect.poll(() => holder.evaluate(async name =>
      (await navigator.locks.query()).pending.filter(lock => lock.name === name).length, name
    )).toBe(actions.length)
  } finally {
    await release()
  }
  await assertLockReleased(holder, tokenA)
}

for (const different of [false, true]) {
  test("M09-B queued storefront additions different=" + different, async ({ isolated }) => {
    const a = await discovery(isolated)
    const b = await discovery(isolated)
    const key = "tabletap:dine-in-cart:visit:" + await scopedId(a.page, tokenA)
    const add = (tab, name) => tab.items.getByRole("button", { name, exact: true })
    await queuedCartEdits(a.page, [add(a, "Add Avocado toast"), add(b, different ? "Add Iced latte" : "Add Avocado toast")])
    for (const {page} of [a,b]) {
      await page.bringToFront()
      await expect(page.locator("header button").first()).toContainText("2")
      const lines = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), key)
      assert.deepEqual(lines.map(x => [x.itemId, x.quantity]).sort(), different ? [["coffee", 1], ["toast", 1]] : [["toast", 2]])
    }
    isolated.assertIsolated()
  })
}

test("M09-B final marker rejection cannot commit an unreported draft", async ({ isolated }) => {
  const { page, dialog, cart, submit } = await cartFixture(isolated, pair)
  await page.evaluate(() => {
    const request = navigator.locks.request.bind(navigator.locks)
    navigator.locks.request = (name, ...args) => {
      if (name.startsWith("cm-cart-write:") && !window.allowMarker)
        return Promise.reject(Error("marker unavailable"))
      return request(name, ...args)
    }
  })
  const inc = dialog.getByRole("button", { name: /Increase/ }).first()
  await inc.click()
  await expect(dialog.locator("output").first()).toHaveText("5")
  await expect(submit).toBeDisabled()
  assert.equal((await cart())[0].quantity, 4)
  await page.evaluate(() => { window.allowMarker = true })
  await inc.click()
  await expect.poll(async () => (await cart())[0].quantity).toBe(6)
  await expect(dialog.locator("output").first()).toHaveText("6")
  await expect(submit).toBeEnabled()
  isolated.assertIsolated()
})

test("M09-B final exact retry remains accessible while marker queries fail", async ({ isolated }) => {
  const first = await newPage(isolated)
  await openCheckout(first, { addItem: true })
  await first.evaluate(() => {
    const send = window.fetch
    window.fetch = async (...args) => {
      const response = await send(...args)
      if (response.url.endsWith("/browser-test/order-mock") && response.status === 201)
        throw new TypeError("lost response")
      return response
    }
  })
  await first.getByRole("button", { name: "Place dine-in order" }).click()
  const retry = page => page.getByRole("button", { name: "Retry the same order" })
  await expect(retry(first)).toBeEnabled()
  const frozen = await readPrimary(first, tokenA)
  const key = "tabletap:dine-in-cart:visit:" + await scopedId(first, tokenA)
  const cart = page => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key)
  assert.ok((await cart(first)).reserved)
  await first.close()
  await isolated.context.addInitScript(() => {
    const query = navigator.locks.query.bind(navigator.locks)
    navigator.locks.query = () => window.restoreMarker ? query() : Promise.reject(Error("query interrupted"))
  })
  const next = await newPage(isolated)
  await expect(next.getByTestId("pending-state")).toHaveText("retryable")
  await openCheckout(next)
  await retry(next).click()
  const ack = next.getByRole("button", { name: "I saved the tracking link" })
  await expect(ack).toBeVisible()
  await expect(next.locator("a[href^='/track/']").first()).toBeVisible()
  await ack.click()
  await assertLockReleased(next, tokenA)
  assert.deepEqual(await readPrimary(next, tokenA), frozen)
  assert.equal((await cart(next)).items[0].quantity, 1)
  await next.evaluate(() => { window.restoreMarker = true })
  await ack.click()
  await expect(next.getByTestId("pending-state")).toHaveText("completed")
  assert.deepEqual((await cart(next)).items, [])
  assert.ok((await cart(next)).consumed)
  assert.equal(isolated.requests.length, 2)
  assert.ok(isolated.requests.every(r => r.key === frozen.idempotencyKey && r.body === frozen.payloadJson))
  assert.equal((await readPrimary(next, tokenA)).orderId, firstOrderId)
  isolated.assertIsolated()
})

test("M09-B final concurrent removal and step cannot resurrect a removed line", async ({ isolated }) => {
  const a = await cartFixture(isolated, pair)
  const b = await discovery(isolated, "en", 375, 820, "normal", "/browser-test/discovery")
  await expect(b.page.locator("header button").first()).toContainText("6")
  await b.page.locator("header button").first().click()
  await queuedCartEdits(a.page, [
    a.dialog.getByRole("button", { name: /Remove ·/ }).first(),
    b.dialog.getByRole("button", { name: /Increase/ }).first(),
  ])
  for (const tab of [a,b]) await expect(tab.dialog.locator("output")).toHaveText(["2"])
  assert.deepEqual(await a.cart(), [pair[1]])
  isolated.assertIsolated()
})

test("M09-B queued increment waits for the preceding storage write", async ({ isolated }) => {
  const a = await cartFixture(isolated, pair)
  const b = await discovery(isolated, "en", 375, 820, "normal", "/browser-test/discovery")
  await expect(b.page.locator("header button").first()).toContainText("6")
  await b.page.locator("header button").first().click()
  const inc = tab => tab.dialog.getByRole("button", {name: /Increase/}).first()
  const release = await waitUntilLockHeld(a.page, tokenA)
  try {
    await observeQueuedExclusiveTableLock(a.page, tokenA)
    await inc(a).click()
    await a.page.evaluate(() => window.__waitForQueuedTableLock())
    // Replay Chrome's stale first read after the next lock grant.
    await b.page.evaluate(lines => {
      const read = Storage.prototype.getItem
      Storage.prototype.getItem = function (key) {
        if (key.startsWith("tabletap:dine-in-cart:visit:")) {
          Storage.prototype.getItem = read
          window.__staleRead = true
          return JSON.stringify(lines)
        }
        return read.call(this, key)
      }
    }, pair)
    await inc(b).click()
    await expect.poll(() => b.page.evaluate(async () =>
      (await navigator.locks.query()).pending.filter(l => l.name.startsWith("tabletap:dine-in-submit:")).length
    )).toBe(2)
  } finally {
    await release()
  }
  await assertLockReleased(a.page, tokenA)
  assert.ok(await b.page.evaluate(() => window.__staleRead))
  for (const tab of [a,b]) await expect(tab.dialog.locator("output").first()).toHaveText("6")
  assert.equal((await a.cart())[0].quantity, 6)
  isolated.assertIsolated()
})

test("M09-B queued cross-tab steps converge after foreground and reload", async ({ isolated }) => {
  const a = await cartFixture(isolated, pair)
  const b = await discovery(isolated, "en", 375, 820, "normal", "/browser-test/discovery")
  await expect(b.page.locator("header button").first()).toContainText("6")
  await b.page.locator("header button").first().click()
  const step = (tab, name) => tab.dialog.getByRole("button", { name }).first()
  for (const other of [/Increase/, /Decrease/]) {
    await queuedCartEdits(a.page, [step(a, /Increase/), step(b, other)])
    assert.equal((await a.cart())[0].quantity, 6)
    for (const tab of [a, b]) {
      await tab.page.bringToFront()
      await expect(tab.dialog.locator("output").first()).toHaveText("6")
    }
  }
  const release = await waitUntilLockHeld(b.page, tokenA)
  try {
    await observeQueuedExclusiveTableLock(a.page, tokenA)
    await step(a, /Increase/).click()
    await a.page.evaluate(() => window.__waitForQueuedTableLock())
    await a.page.reload()
  } finally {
    await release()
  }
  await assertLockReleased(b.page, tokenA)
  // A navigated-away, still queued edit never acquired the lock.
  assert.equal((await a.cart())[0].quantity, 6)
  await expect(a.page.locator("header button").first()).toContainText("8")
  isolated.assertIsolated()
})

test("F2 review concurrent edits and conflicting failed removal", async ({ isolated }) => {
  const { page, dialog, cart, submit } = await cartFixture(isolated, pair)
  const other = await discovery(isolated, "en", 375, 820, "normal", "/browser-test/discovery")
  await expect(other.page.locator("header button").first()).toContainText("6")
  await other.page.locator("header button").first().click()
  const inc = (d) => d.getByRole("button", { name: /Increase/ }).first()
  await Promise.all([inc(dialog).click(), inc(other.dialog).click()])
  for (const d of [dialog, other.dialog]) await expect(d.locator("output").first()).toHaveText("6")
  await blockCartWrites(page)
  await dialog
    .getByRole("button", { name: /Remove ·/ })
    .last()
    .click()
  await expect(dialog.locator("article")).toHaveCount(1)
  await expect(submit).toBeDisabled()
  await inc(other.dialog).click()
  const restore = dialog.getByRole("button", { name: "Load saved cart" })
  await expect(restore).toBeVisible()
  await expect(dialog.locator("article")).toHaveCount(1)
  assert.equal((await cart())[0].quantity, 7)
  await restore.click()
  await expect(dialog.locator("article")).toHaveCount(2)
  await expect(dialog.locator("output").first()).toHaveText("7")
  await expect(submit).toBeEnabled()
  isolated.assertIsolated()
})

test("F2 review failed last removal remains recoverable", async ({ isolated }) => {
  const { dialog, page, cart } = await cartFixture(isolated, [cartDish("toast")])
  await blockCartWrites(page)
  await dialog.getByRole("button", { name: /Remove ·/ }).click()
  await expect(dialog.locator("article")).toHaveCount(0)
  assert.equal((await cart()).length, 1)
  await page.evaluate(() => (window.allowCart = true))
  await dialog.getByRole("button", { name: "Save cart" }).click()
  await expect.poll(cart).toEqual([])
  await expect(dialog.getByRole("alert")).toHaveCount(0)
  isolated.assertIsolated()
})

test("F2 review navigation while a cart edit waits for another tab", async ({ isolated }) => {
  const { page, dialog } = await cartFixture(isolated, [cartDish("toast", 9)])
  const holder = await newPage(isolated)
  const release = await waitUntilLockHeld(holder, tokenA)
  await observeQueuedExclusiveTableLock(page, tokenA)
  try {
    await dialog.getByRole("button", { name: /Increase/ }).click()
    await page.evaluate(() => window.__waitForQueuedTableLock())
    await page.goto("/browser-test/discovery?second=1")
  } finally {
    await release()
  }
  await assertLockReleased(page, tokenA)
  await page.locator("header button").first().click()
  await expect(dialog.locator("article")).toHaveCount(0)
  await expect(dialog.getByRole("alert")).toHaveCount(0)
  const key = "tabletap:dine-in-cart:visit:" + (await scopedId(page, tokenB))
  assert.equal(await page.evaluate((k) => localStorage.getItem(k), key), null)
  isolated.assertIsolated()
})



const visitHeader = "x-clickmenu-visit"
const initialVisit = "1".repeat(64)
function visitFixture(count = 12) {
  const rounds = Array.from({ length: count }, (_, i) => {
    const status = ["pending", "confirmed", "preparing", "completed", "rejected", "cancelled"][i % 6]
    const items = [
      { name: "Shakshuka", unit: 12500, total: 12500, quantity: 1, options: [{ name: "Feta", price: 500 }] },
    ]
    if (i === 0) items.push({ name: "Shakshuka", unit: 12000, total: 12000, quantity: 1, options: [] })
    return {
      number: i + 1,
      time: 1800000000000 + i * 120000,
      status,
      items,
      total: i ? 12500 : 24500,
      ...(i === 0 ? { cancel: { ticket: firstOrderId, revision: "1" } } : {}),
    }
  })
  return {
    state: "owner",
    claim: "a".repeat(64),
    orderingEnabled: true,
    rounds,
    requested: false,
    accepted: count === 1 ? 0 : 75000,
    pending: count === 1 ? 24500 : 37000,
    reads: [],
    commands: [],
  }
}
async function visitPage(isolated, v, lang = "en", width = 375, height = 820) {
  await isolated.context.route("**/api/dine-in/context", async (r) => {
    const { page } = r.request().postDataJSON()
    assert.equal(r.request().method(), "POST")
    v.reads.push(page)
    if (v.fail) return r.fulfill({ status: 503, json: {} })
    const { state, claim, orderingEnabled, accepted, pending, requested, rounds } = v
    return r.fulfill({
      headers: { [visitHeader]: v.visitTag ?? initialVisit },
      json: {
        state,
        orderingEnabled,
        claim: state === "other" ? undefined : claim,
        session:
          state === "available"
            ? null
            : {
                accepted,
                pending,
                requested,
                page,
                count: rounds.length,
                rounds: rounds
                  .slice(page * 10, page * 10 + 10)
                  .map((row) => (state === "owner" ? row : { ...row, cancel: undefined })),
              },
      },
    })
  })
  await isolated.context.route("**/api/dine-in/session", async (r) => {
    const req = r.request()
    v.commands.push([req.method(), req.headers()["idempotency-key"], req.postDataJSON()])
    if (v.command) return v.command(r)
    v.requested = true
    return r.fulfill({ json: {} })
  })
  return discovery(isolated, lang, width, height, "normal", "/browser-test/discovery")
}

const visitButton = (root, name) => root.getByRole("button", { name, exact: true })
const doublePress = (button) =>
  button.evaluate((b) => {
    b.click()
    b.click()
  })

for (const [lang, width, height] of [
  ["en", 320, 720],
  ["fr", 320, 720],
  ["ar", 320, 720],
  ["en", 375, 820],
  ["fr", 375, 820],
  ["ar", 375, 820],
  ["ar", 390, 844],
  ["fr", 430, 900],
  ["en", 768, 1024],
  ["ar", 1024, 768],
  ["fr", 1280, 900],
  ["en", 1440, 940],
])
  test("F3 direct orders and bill " + lang + width, async ({ isolated }) => {
    const v = visitFixture()
    if (lang === "fr") v.rounds[1].items[0].name = "Chakchouka aux poivrons grillés et au fromage de brebis"
    if (lang === "ar") v.rounds[0].items[0].name = "شكشوكة Shakshuka"
    const { page, dialog } = await visitPage(isolated, v, lang, width, height)
    await freezeVisit(page)
    const nav = page.locator("nav.fixed button")
    await expect(nav).toHaveCount(3)
    const reads = v.reads.length
    for (const button of await nav.all()) {
      const rect = await button.boundingBox()
      assert.ok(rect.width >= 44 && rect.height >= 48 && rect.y + rect.height <= height - 15)
    }
    await noPageOverflow(page)
    await nav.nth(1).click()
    await expect(dialog.locator("article")).toHaveCount(10)
    await expect(page.locator("nav.fixed")).toHaveCSS("opacity", "0")
    await expect(dialog.locator("nav button").nth(1)).toHaveAttribute("aria-current", "page")
    await expect(dialog.locator("article").first()).toContainText("Feta")
    await expect(dialog.locator("article").first().locator(".money")).toHaveCount(4)
    await expect(dialog.locator("textarea,a[href*='/track/']")).toHaveCount(0)
    const fit = async () => {
      await noPageOverflow(page)
      await expect.poll(() => dialog.evaluate((d) => d.scrollWidth - d.clientWidth)).toBe(0)
    }
    await fit()
    await dialog.locator("nav button").last().click()
    const money = dialog.locator("section .money")
    await expect(money.first()).toHaveText("75 TND")
    if (width === 375) {
      for (const el of [money.first(), money.nth(1), dialog.locator("section button").first()]) {
        const box = await el.boundingBox()
        assert.ok(box.y > 0 && box.y + box.height < height)
      }
    }
    await expect(money.nth(1)).toHaveText("37 TND")
    await expect(dialog.locator("article button")).toHaveCount(0)
    await fit()
    if (width === 320) {
      await page.evaluate(() => (document.documentElement.style.fontSize = "32px"))
      await fit()
    }
    assert.equal(v.reads.length, reads)
    assert.equal(v.commands.length, 0)
    await page.keyboard.press("Escape")
    await page.clock.runFor(300)
    await expect(nav.nth(1)).toBeFocused()
    await expect(page.locator("nav.fixed")).toHaveCSS("opacity", "1")
    isolated.assertIsolated()
  })

test("F3 request survives close, uncertain retry, concurrent activation and navigation", async ({
  isolated,
}) => {
  const v = visitFixture(1)
  const { page, dialog } = await visitPage(isolated, v)
  const bill = visitButton(page, "Bill")
  await bill.click()
  await expect(dialog.locator(".money").first()).toHaveText("0 TND")
  let release
  const held = new Promise((resolve) => (release = resolve))
  v.command = async (r) => {
    await held
    return r.abort()
  }
  const request = visitButton(dialog, "Request bill")
  await doublePress(request)
  await expect.poll(() => v.commands.length).toBe(1)
  await visitButton(dialog, "Orders").click()
  await page.keyboard.press("Escape")
  await bill.click()
  await expect(request).toBeDisabled()
  release()
  await expect(dialog.getByRole("alert")).toBeVisible()
  await expect(request).toBeEnabled()
  v.command = null
  await request.click()
  await expect(dialog.getByText("Bill requested", { exact: false })).toBeVisible()
  assert.deepEqual(v.commands[0], v.commands[1])
  assert.equal(v.commands.length, 2)
  assert.equal(v.commands[0][0], "POST")
  assert.ok(v.commands[0][1])
  assert.deepEqual(v.commands[0][2], { action: "request", claim: v.claim, tableToken: tokenA })
  await page.keyboard.press("Escape")
  await page.locator("#menu article").nth(1).getByRole("button").last().click()
  await expect(page.locator("nav.fixed button").first()).toContainText("(1)")
  await page.locator("nav.fixed button").first().click()
  await expect(visitButton(dialog, "Place dine-in order")).toBeEnabled()
  assert.equal(isolated.requests.length, 0)
})

test("F3 cancellation confirmation is revision bound and failures outlive the action", async ({
  isolated,
}) => {
  const v = visitFixture()
  const { page, dialog } = await visitPage(isolated, v)
  await visitButton(page, "Orders").click()
  const start = visitButton(dialog, "Cancel this order")
  const confirm = visitButton(dialog, "Yes, cancel order")
  await start.click()
  await expect(visitButton(dialog, "Keep order")).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(start).toBeFocused()
  await start.click()
  v.rounds[0].cancel.revision = "2"
  await visitButton(dialog, "Refresh status").click()
  await expect(confirm).toHaveCount(0)
  assert.equal(v.commands.length, 0)
  await start.click()
  v.command = (r) => {
    v.rounds[0].status = "confirmed"
    delete v.rounds[0].cancel
    v.accepted += 24500
    v.pending -= 24500
    return r.fulfill({ status: 409, json: {} })
  }
  await doublePress(confirm)
  await expect(dialog.getByRole("alert")).toBeVisible()
  await expect(start).toHaveCount(0)
  await expect(dialog.locator("article").first()).toContainText("Confirmed")
  assert.equal(v.commands.length, 1)
  assert.deepEqual(v.commands[0][2], {
    action: "cancel",
    claim: v.claim,
    tableToken: tokenA,
    ticket: firstOrderId,
    revision: "2",
  })
  await visitButton(dialog, "Bill").click()
  await expect(dialog.locator(".money").first()).toHaveText("99.500 TND")
})

test("F3 pagination failure hides unsafe data and restores the requested page", async ({ isolated }) => {
  const v = visitFixture()
  const { page, dialog } = await visitPage(isolated, v)
  await visitButton(page, "Bill").click()
  v.fail = true
  await visitButton(dialog, "Later").click()
  await expect(dialog.locator("article")).toHaveCount(0)
  v.fail = false
  await visitButton(dialog, "Check ordering access").click()
  await expect(dialog.locator("article")).toHaveCount(2)
  await expect(dialog.locator("article").first()).toContainText("Order 11")
  await expect(dialog.getByText("Not included in the bill")).toHaveCount(2)
  await expect(dialog.locator(".money").first()).toHaveText("75 TND")
  v.rounds.push({ ...v.rounds[1], number: 13 })
  v.accepted += 12500
  await visitButton(dialog, "Refresh status").click()
  await expect(dialog.locator("article")).toHaveCount(3)
  await visitButton(dialog, "Earlier").click()
  await expect(dialog.locator("article")).toHaveCount(10)
  await expect(dialog.locator(".money").first()).toHaveText("87.500 TND")
  assert.deepEqual(v.reads.slice(-4), [1, 1, 1, 0])
  assert.equal(v.commands.length, 0)
})

test("F3 viewer keeps a local draft, can read the bill directly and has no private actions", async ({
  isolated,
}) => {
  const v = visitFixture()
  v.state = "other"
  const { page, dialog, items } = await visitPage(isolated, v)
  const bill = visitButton(page, "Bill")
  await expect(bill).toBeVisible()
  const key = "tabletap:dine-in-cart:visit:" + (await scopedId(page, tokenA))
  await page.evaluate(([key, lines]) => localStorage.setItem(key, JSON.stringify(lines)), [key, pair])
  await freezeVisit(page)
  await expect(page.locator("#menu")).toContainText("Your unsent items")
  await expect(items.first().getByRole("button")).toHaveCount(1)
  const reads = v.reads.length
  await bill.click()
  await expect(dialog.getByRole("heading", { name: "Bill", exact: true })).toHaveCount(1)
  await expect(dialog.getByText("75 TND")).toBeVisible()
  for (const name of ["Bill", "Orders"]) {
    await visitButton(dialog, name).click()
    await expect(dialog.locator("nav button")).toHaveCount(2)
    await expect(dialog.locator("textarea,input,a,footer,article button")).toHaveCount(0)
    await expect(visitButton(dialog, "Request bill")).toHaveCount(0)
  }
  assert.equal(v.reads.length, reads)
  assert.deepEqual(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key), pair)
  assert.equal(v.commands.length + isolated.requests.length, 0)
})

test("F3 reset while confirming, changed access, unowned checkout and immediate reuse", async ({
  isolated,
}) => {
  const v = visitFixture()
  const { page, dialog } = await visitPage(isolated, v)
  await visitButton(page, "Orders").click()
  await visitButton(dialog, "Cancel this order").click()
  v.state = "unowned"
  v.claim = "c".repeat(64)
  await visitButton(dialog, "Refresh status").click()
  await expect(dialog.getByText(/Ordering access changed/)).toBeVisible()
  await expect(dialog.locator("article button")).toHaveCount(0)
  await visitButton(dialog, "Later").click()
  await expect(dialog.getByText(/Order 11/)).toBeVisible()
  await visitButton(dialog, "Bill").click()
  await expect(visitButton(dialog, "Request bill")).toHaveCount(0)
  await visitButton(dialog, "Check ordering access").click()
  await expect(dialog.getByText(/Ordering was reset/)).toBeVisible()
  await expect(dialog.locator("nav button")).toHaveCount(3)
  v.state = "other"
  v.rounds = visitFixture(1).rounds
  v.rounds[0].items[0].name = "New breakfast"
  v.accepted = 0
  v.pending = 24500
  await visitButton(dialog, "Earlier").click()
  await expect(dialog.getByText(/New breakfast/)).toBeVisible()
  await expect(dialog).not.toContainText("Order 11")
  await expect(dialog.locator("nav button")).toHaveCount(2)
  assert.equal(v.commands.length + isolated.requests.length, 0)
})

test("F3 delayed cancellation result cannot restore authority after reconnect", async ({ isolated }) => {
  const v = visitFixture()
  const { page, dialog } = await visitPage(isolated, v)
  await visitButton(page, "Orders").click()
  await visitButton(dialog, "Cancel this order").click()
  let release
  const gate = new Promise((resolve) => (release = resolve))
  v.command = async (r) => {
    await gate
    return r.fulfill({ status: 409, json: {} })
  }
  await visitButton(dialog, "Yes, cancel order").click()
  await expect.poll(() => v.commands.length).toBe(1)
  v.state = "other"
  await page.evaluate(() => {
    window.dispatchEvent(new Event("offline"))
    window.dispatchEvent(new Event("online"))
  })
  await expect(dialog.locator("nav button")).toHaveCount(2)
  const reads = v.reads.length
  release()
  await expect.poll(() => v.reads.length).toBeGreaterThan(reads)
  await expect(dialog.locator("article button")).toHaveCount(0)
  await expect(dialog.getByRole("alert")).toHaveCount(0)
  await page.reload()
  await expect(page.locator("nav.fixed button")).toHaveCount(2)
  assert.equal(v.commands.length, 1)
})

test("F3 shared progress does not expose or replace frozen checkout while paused", async ({ isolated }) => {
  const v = visitFixture()
  v.orderingEnabled = false
  const { page, dialog } = await visitPage(isolated, v)
  const saved = pendingRecord(tokenA, Buffer.alloc(32, 2).toString("base64url"))
  await seedRecords(page, tokenA, saved, null)
  await page.reload()
  await visitButton(page, "Saved order").click()
  await expect(visitButton(dialog, "Retry the same order")).toBeEnabled()
  await visitButton(dialog, "Bill").click()
  await expect(dialog.getByText(/previous submission/)).toHaveCount(0)
  await expect(dialog.locator("a,textarea")).toHaveCount(0)
  await visitButton(dialog, "Saved order").click()
  await expect(visitButton(dialog, "Retry the same order")).toBeEnabled()
  assert.equal((await readPrimary(page, tokenA)).payloadJson, saved.payloadJson)
  assert.equal(v.commands.length + isolated.requests.length, 0)
})

test("F3 keyboard navigation and passive loss of cancel eligibility", async ({ isolated }) => {
  const v = visitFixture()
  const { page, dialog } = await visitPage(isolated, v, "en", 320, 720)
  await page.clock.install()
  await page.reload()
  const opener = visitButton(page.locator("nav.fixed"), "Orders")
  await opener.focus()
  await page.keyboard.press("Enter")
  await expect(dialog).toBeVisible()
  const start = visitButton(dialog, "Cancel this order")
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab")
    await expect(dialog.locator("button:focus")).toHaveCount(1)
    if (await start.evaluate((b) => b === document.activeElement)) break
  }
  await expect(start).toBeFocused()
  await page.keyboard.press("Shift+Tab")
  await expect(visitButton(dialog, "Later")).toBeFocused()
  await page.keyboard.press("Tab")
  await expect(start).toBeFocused()
  await page.keyboard.press("Enter")
  await page.keyboard.press("Tab")
  const confirm = visitButton(dialog, "Yes, cancel order")
  await expect(confirm).toBeFocused()
  assert.ok(
    await confirm.evaluate((b) => {
      const rect = b.getBoundingClientRect()
      return (
        rect.top >= b.closest("[role=dialog]").querySelector("header").getBoundingClientRect().bottom &&
        rect.bottom <= innerHeight
      )
    })
  )
  v.rounds[0].status = "confirmed"
  delete v.rounds[0].cancel
  await page.clock.fastForward(16000)
  await expect(confirm).toHaveCount(0)
  await expect(dialog.locator("section")).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(dialog).toBeHidden()
  await expect(opener).toBeFocused()
  assert.equal(v.commands.length, 0)
})

test("F3 two tabs reconcile an external bill request and large recorded amounts", async ({ isolated }) => {
  const v = visitFixture()
  v.rounds[1].items[0].unit = 90000000
  v.rounds[1].items[0].quantity = 10
  v.rounds[1].items[0].total = v.rounds[1].total = 900000000
  v.accepted += 900000000 - 12500
  const { page, dialog } = await visitPage(isolated, v, "en", 320, 720)
  await visitButton(page, "Bill").click()
  await expect(dialog.locator(".money").first()).toHaveText(/900,?062\.500 TND/)
  const other = await discovery(isolated, "en", 375, 820, "normal", "/browser-test/discovery")
  await visitButton(other.page, "Bill").click()
  await visitButton(other.dialog, "Request bill").click()
  await expect(other.dialog.getByText(/Bill requested/)).toBeVisible()
  await visitButton(dialog, "Refresh status").click()
  await expect(visitButton(dialog, "Request bill")).toHaveCount(0)
  await expect(dialog.getByText(/Bill requested/)).toBeVisible()
  await noPageOverflow(page)
  assert.equal(await dialog.evaluate((d) => d.scrollWidth - d.clientWidth), 0)
  assert.equal(v.commands.length, 1)
})

test("F3 rapid pages supersede delayed results, then turnover removes the opener", async ({ isolated }) => {
  const v = visitFixture()
  const { page, dialog } = await visitPage(isolated, v)
  await visitButton(page, "Orders").click()
  let release
  const gate = new Promise((resolve) => (release = resolve))
  await page.route(
    "**/api/dine-in/context",
    async (r) => {
      await gate
      return r.fulfill({
        json: {
          state: "other",
          session: { count: 12, page: 1, rounds: v.rounds.slice(10), accepted: 1, pending: 0 },
        },
      })
    },
    { times: 1 }
  )
  const held = page.waitForRequest("**/api/dine-in/context")
  await visitButton(dialog, "Later").click()
  await held
  await visitButton(dialog, "Refresh status").click()
  v.state = "available"
  const returned = page.waitForResponse("**/api/dine-in/context")
  release()
  await returned
  await expect(dialog.getByText(/previous visit has ended/)).toBeVisible()
  await expect(dialog.locator("article")).toHaveCount(0)
  await page.keyboard.press("Escape")
  await expect(page.locator("#menu button:focus")).toHaveCount(1)
  assert.equal(v.commands.length, 0)
})

test("F3 available cart then ownership changes during placement", async ({ isolated }) => {
  const v = visitFixture()
  v.state = "available"
  const { page, dialog, items } = await visitPage(isolated, v)
  // Until context resolves, the only button opens product details.
  await items.nth(1).getByRole("button", { name: "Add Avocado toast", exact: true }).click()
  await expect(page.locator("button.fixed")).toBeVisible()
  await page.locator("button.fixed").click()
  let posts = 0
  await page.route("**/api/dine-in/orders", (r) => {
    posts++
    v.state = "other"
    return r.fulfill({ status: 409, json: { code: "stale_revision" } })
  })
  await visitButton(dialog, "Place dine-in order").click()
  await expect(dialog.locator("nav button")).toHaveCount(2)
  await expect(dialog.locator("a,textarea,footer")).toHaveCount(0)
  await expect(visitButton(dialog, "Retry the same order")).toHaveCount(0)
  assert.equal(posts, 1)
  assert.equal(v.commands.length, 0)
})

async function reviewVisit(isolated, lang = "en", width = 375) {
  const v = visitFixture()
  v.rounds[6].cancel = { ticket: secondOrderId, revision: "2" }
  const { page, dialog } = await visitPage(isolated, v, lang, width, width === 320 ? 720 : 820)
  await freezeVisit(page)
  await expect(page.locator("nav.fixed button")).toHaveCount(3)
  const orders = () => page.getByRole("navigation").getByRole("button").nth(1).click()
  const bill = () => page.getByRole("navigation").getByRole("button").last().click()
  const request = dialog.locator("section button").first()
  const row = dialog.locator("article").first()
  async function cancel() {
    await row.getByRole("button").first().click()
    await row.getByRole("button").last().click()
  }
  const alert = dialog.getByRole("alert")
  const refresh = visitButton(dialog, "Refresh status")
  return { page, dialog, v, orders, bill, request, row, cancel, alert, refresh }
}

function resolveRound(v, status) {
  v.rounds[0].status = status
  delete v.rounds[0].cancel
  v.pending -= 24500
  if (status === "confirmed") v.accepted += 24500
}

for (const outcome of ["cancelled", "confirmed", "pending", "unavailable"]) {
  test("F3 review lost cancellation " + outcome, async ({ isolated }) => {
    const { page, dialog, v, orders, bill, row, cancel, alert, refresh } = await reviewVisit(isolated)
    await orders()
    const reads = v.reads.length
    v.command = (r) => {
      if (outcome === "unavailable") v.fail = true
      else if (outcome !== "pending") resolveRound(v, outcome)
      return r.abort()
    }
    await cancel()
    await expect.poll(() => v.reads.length).toBe(reads + 1)
    if (outcome === "unavailable") {
      await expect(dialog.locator("article")).toHaveCount(0)
      v.fail = false
      await expect(visitButton(dialog, "Check ordering access")).toBeVisible()
      await visitButton(dialog, "Check ordering access").click()
      await expect(row).toBeVisible()
    }
    await expect(refresh).toBeEnabled()
    assert.equal(v.commands.length, 1)
    assert.ok(v.commands[0][1])
    assert.deepEqual(v.commands[0][2], {
      tableToken: tokenA,
      claim: v.claim,
      action: "cancel",
      ticket: firstOrderId,
      revision: "1",
    })
    if (outcome === "cancelled") {
      await expect(row).toContainText("This order was cancelled.")
      await expect(row).toContainText("Not included in the bill")
    }
    await expect(alert).toHaveCount(outcome === "cancelled" ? 0 : 1, { timeout: 1200 })
    if (outcome !== "cancelled")
      await expect(alert).toContainText(
        outcome === "confirmed" ? "Order 1 has changed" : "Cancellation of order 1"
      )
    await expect(page.getByRole("navigation")).toHaveCount(1)
    await bill()
    await expect(dialog.locator(".money").first()).toHaveText(
      outcome === "confirmed" ? "99.500 TND" : "75 TND"
    )
    await expect(dialog.locator(".money").nth(1)).toHaveText(
      v.pending === 37000 ? "37 TND" : "12.500 TND"
    )
    await orders()
    await refresh.click()
    await expect.poll(() => v.reads.length).toBe(reads + (outcome === "unavailable" ? 3 : 2))
    await expect(alert).toHaveCount(outcome === "cancelled" ? 0 : 1)
    assert.equal(v.commands.length, 1)
    if (outcome === "pending" || outcome === "unavailable") {
      v.command = (r) => {
        resolveRound(v, "cancelled")
        return r.fulfill({ json: {} })
      }
      await cancel()
      await expect(row).toContainText("This order was cancelled.")
      assert.equal(v.commands.length, 2)
      assert.deepEqual(v.commands[1], v.commands[0])
    }
    await noPageOverflow(page)
  })
}

for (const [action, header, seconds] of [
  ["request", "8", 8],
  ["cancel", "8", 8],
  ["request", null, 15],
  ["cancel", "3oops", 15],
]) {
  test("F3 review throttle " + action + " " + header, async ({ isolated }) => {
    const { page, dialog, v, orders, bill, row, cancel, alert, request, refresh } =
      await reviewVisit(isolated)
    v.command = (r) => r.fulfill({ status: 429, headers: header ? { "Retry-After": header } : {}, json: {} })
    const open = action === "request" ? bill : orders
    const press = action === "request" ? () => request.click() : cancel
    const button = action === "request" ? request : row.getByRole("button").first()
    await open()
    const reads = v.reads.length
    await press()
    await expect.poll(() => v.reads.length).toBe(reads + 1)
    await expect(refresh).toBeEnabled()
    await expect(alert).toHaveCount(1)
    await expect(button).toBeDisabled({ timeout: 1200 })
    await expect(alert).toContainText("Please wait")
    await doublePress(button)
    await orders()
    await expect(row.getByRole("button")).toBeDisabled()
    await bill()
    await expect(request).toBeDisabled()
    await page.keyboard.press("Escape")
    await page.clock.runFor(300)
    await expect(dialog).toBeHidden()
    await open()
    await page.clock.fastForward(seconds * 1000 - 301)
    await expect(button).toBeDisabled()
    assert.equal(v.commands.length, 1)
    const unlock = seconds === 15 ? await waitUntilLockHeld(page, tokenA) : null
    if (unlock) await observeQueuedExclusiveTableLock(page, tokenA)
    await page.clock.fastForward(1)
    await expect(button).toBeEnabled()
    await expect(alert).toHaveCount(0)
    assert.equal(v.commands.length, 1)
    if (unlock) {
      await page.evaluate(() => window.__waitForQueuedTableLock())
      assert.equal(v.reads.length, reads + 1)
      await unlock()
      await expect.poll(() => v.reads.length).toBe(reads + 2)
    }
    assert.equal(v.reads.length, reads + (seconds === 15 ? 2 : 1))
    v.command = (r) => {
      if (action === "request") v.requested = true
      else resolveRound(v, "cancelled")
      return r.fulfill({ json: {} })
    }
    await press()
    await expect(dialog).toContainText(action === "request" ? "Bill requested" : "This order was cancelled.")
    assert.equal(v.commands.length, 2)
    assert.deepEqual(v.commands[1], v.commands[0])
    assert.equal(v.commands[0][0], "POST")
    assert.equal(v.commands[0][2].action, action)
    assert.ok(v.commands[0][1])
  })
}

test("F3 review only the original cancelled round resolves uncertainty across pages", async ({
  isolated,
}) => {
  const { v, dialog, orders, cancel, alert, refresh } = await reviewVisit(isolated)
  v.command = (r) => r.abort()
  await orders()
  await cancel()
  await expect(alert).toContainText("order 1 ")
  v.rounds[6].status = "cancelled"
  delete v.rounds[6].cancel
  v.pending -= 12500
  await refresh.click()
  await expect(dialog.locator("article").nth(6)).toContainText("This order was cancelled.")
  await expect(alert).toHaveCount(1)
  await visitButton(dialog, "Later").click()
  await expect(dialog.locator("article")).toHaveCount(2)
  await expect(alert).toHaveCount(1)
  resolveRound(v, "cancelled")
  await visitButton(dialog, "Earlier").click()
  await expect(dialog.locator("article").first()).toContainText("This order was cancelled.")
  await expect(alert).toHaveCount(0)
  await visitButton(dialog, "Later").click()
  await expect(dialog.locator("article")).toHaveCount(2)
  await expect(alert).toHaveCount(0)
  assert.equal(v.commands.length, 1)
})

for (const outcome of ["other", "requested", "confirmed", "cancelled"]) {
  test("F3 review cooldown reconciles " + outcome, async ({ isolated }) => {
    const { v, dialog, orders, bill, request, cancel, alert, refresh, page, row } =
      await reviewVisit(isolated)
    v.command = (r) => r.fulfill({ status: 429, headers: { "Retry-After": "8" }, json: {} })
    if (outcome === "requested") {
      await bill()
      await request.click()
    } else {
      await orders()
      await cancel()
    }
    await expect(alert).toHaveCount(1)
    if (outcome === "requested") v.requested = true
    else if (outcome === "other") v.state = "other"
    else resolveRound(v, outcome)
    await refresh.click()
    await expect(alert).toHaveCount(0)
    if (outcome === "requested") await expect(dialog.getByText(/Bill requested/)).toBeVisible()
    else await expect(row.locator("button")).toHaveCount(0)
    await page.clock.fastForward(8000)
    await expect(alert).toHaveCount(0)
    if (outcome === "requested") await expect(visitButton(dialog, "Request bill")).toHaveCount(0)
    else await expect(row.locator("button")).toHaveCount(0)
    assert.equal(v.commands.length, 1)
  })
}


test("F3 review delayed throttle after turnover does not warn a replacement viewer", async ({ isolated }) => {
  const { v, page, dialog, orders, cancel, alert } = await reviewVisit(isolated)
  let release
  const gate = new Promise((resolve) => (release = resolve))
  v.command = async (r) => {
    await gate
    return r.fulfill({ status: 429, headers: { "Retry-After": "8" }, json: {} })
  }
  await orders()
  await cancel()
  await expect.poll(() => v.commands.length).toBe(1)
  v.state = "other"
  v.rounds = visitFixture(1).rounds
  v.accepted = 0
  v.pending = 24500
  await page.evaluate(() => {
    window.dispatchEvent(new Event("offline"))
    window.dispatchEvent(new Event("online"))
  })
  await expect(dialog.locator("article")).toHaveCount(1)
  const reads = v.reads.length
  release()
  await expect.poll(() => v.reads.length).toBe(reads + 1)
  await expect(visitButton(dialog, "Refresh status")).toBeEnabled()
  await expect(dialog.locator("article button")).toHaveCount(0)
  await expect(alert).toHaveCount(0)
  assert.equal(v.commands.length, 1)
})

async function overlapVisit(isolated, lang = "en", width = 375) {
  const ctx = await reviewVisit(isolated, lang, width)
  const { v, dialog } = ctx
  const reads = v.reads.length
  v.command = (r) => r.abort()
  async function seventh() {
    const buttons = dialog.locator("article").nth(6).getByRole("button")
    await buttons.first().click()
    await buttons.last().click()
  }
  function resolveSeventh() {
    v.rounds[6].status = "cancelled"
    delete v.rounds[6].cancel
    v.pending -= 12500
  }
  function counts(posts, contexts) {
    assert.equal(v.commands.length, posts)
    assert.equal(v.reads.length - reads, contexts)
  }
  return { ...ctx, seventh, resolveSeventh, counts }
}

test("F3 overlap A two lost cancellations resolve independently across pages", async ({ isolated }) => {
  const { v, page, dialog, orders, cancel, seventh, alert, refresh, resolveSeventh, counts } =
    await overlapVisit(isolated)
  await orders()
  await cancel()
  await expect(alert).toContainText("order 1 ")
  await seventh()
  await expect(refresh).toBeEnabled()
  counts(2, 2)
  assert.notEqual(v.commands[0][1], v.commands[1][1])
  assert.deepEqual(
    v.commands.map((c) => c[2].ticket),
    [firstOrderId, secondOrderId]
  )
  await expect(alert).toHaveCount(1)
  await expect(alert).toContainText(/1.*7/, { timeout: 1500 })
  for (const [, key, body] of v.commands) {
    for (const value of [key, body.ticket, body.claim, body.tableToken])
      await expect(dialog).not.toContainText(value)
  }
  await visitButton(dialog, "Later").click()
  await expect(dialog.locator("article")).toHaveCount(2)
  await expect(alert).toContainText(/1.*7/)
  await page.keyboard.press("Escape")
  await page.clock.runFor(300)
  await expect(dialog).toBeHidden()
  await orders()
  await expect(alert).toContainText(/1.*7/)
  resolveSeventh()
  await visitButton(dialog, "Earlier").click()
  await expect(dialog.locator("article").nth(6)).toContainText("This order was cancelled.")
  await expect(alert).toContainText("Cancellation of order 1 ")
  await expect(alert).not.toContainText("7")
  counts(2, 4)
  resolveRound(v, "cancelled")
  await refresh.click()
  await expect(alert).toHaveCount(0)
  counts(2, 5)
})

for (const billLimit of [true, false]) {
  test(
    "F3 overlap " + (billLimit ? "B bill" : "C same retry") + " throttled after lost cancellation",
    async ({ isolated }) => {
      const { v, page, orders, cancel, alert, request, row, bill, counts, refresh } =
        await overlapVisit(isolated)
      await orders()
      await cancel()
      await expect(alert).toContainText("order 1 ")
      v.command = (r) => r.fulfill({ status: 429, headers: { "Retry-After": "8" }, json: {} })
      if (billLimit) {
        await bill()
        await request.click()
      } else {
        await cancel()
      }
      await expect(alert).toContainText("Please wait")
      await expect(refresh).toBeEnabled()
      await bill()
      await expect(request).toBeDisabled()
      await orders()
      await expect(row.getByRole("button")).toBeDisabled()
      await page.clock.fastForward(7999)
      await expect(row.getByRole("button")).toBeDisabled()
      counts(2, 2)
      await page.clock.fastForward(1)
      await expect(row.getByRole("button")).toBeEnabled()
      await expect(alert).toContainText("Cancellation of order 1 ", { timeout: 1500 })
      counts(2, 2)
      if (!billLimit) assert.deepEqual(v.commands[1], v.commands[0])
      v.command = (r) => {
        resolveRound(v, "cancelled")
        return r.fulfill({ json: {} })
      }
      await cancel()
      await expect(row).toContainText("This order was cancelled.")
      await expect(alert).toHaveCount(0)
      counts(3, 3)
      assert.deepEqual(v.commands[2], v.commands[0])
    }
  )
}

test("F3 overlap D uncertain bill survives cancellation failure and success", async ({ isolated }) => {
  const { v, dialog, orders, cancel, alert, request, row, bill, counts, refresh } =
    await overlapVisit(isolated)
  await bill()
  await request.click()
  await expect(alert).toContainText("bill request")
  await orders()
  await cancel()
  await expect(alert).toContainText("order 1 ")
  await expect(alert).toContainText("bill request", { timeout: 1500 })
  v.fail = true
  await refresh.click()
  await expect(row).toHaveCount(0)
  v.fail = false
  await visitButton(dialog, "Check ordering access").click()
  await expect(alert).toContainText("bill request")
  await expect(alert).toContainText("order 1 ")
  v.command = (r) => {
    resolveRound(v, "cancelled")
    return r.fulfill({ json: {} })
  }
  await cancel()
  await expect(row).toContainText("This order was cancelled.")
  await expect(alert).toContainText("bill request")
  await expect(alert).not.toContainText("order 1 ")
  counts(3, 5)
  await bill()
  v.command = null
  await request.click()
  await expect(alert).toHaveCount(0)
  counts(4, 6)
  assert.deepEqual(v.commands[2], v.commands[1])
  assert.deepEqual(v.commands[3], v.commands[0])
})

for (const outcome of ["other", "replacement"]) {
  test("F3 overlap clears multiple outcomes on " + outcome, async ({ isolated }) => {
    const { v, dialog, orders, cancel, seventh, alert, refresh, counts } = await overlapVisit(isolated)
    await orders()
    await cancel()
    await expect(alert).toContainText("order 1 ")
    await seventh()
    await expect(alert).toContainText(/1.*7/)
    if (outcome === "other") v.state = "other"
    else {
      v.claim = "b".repeat(64)
      v.rounds = visitFixture(1).rounds
      v.accepted = 0
      v.pending = 24500
    }
    await refresh.click()
    await expect(alert).toHaveCount(0)
    await expect(dialog.locator("article button")).toHaveCount(0)
    if (outcome === "replacement") {
      await visitButton(dialog, "Check ordering access").click()
      await expect(dialog.locator("article button")).toHaveCount(1)
      await expect(alert).toHaveCount(0)
    }
    counts(2, outcome === "other" ? 3 : 4)
  })
}

test("F3 overlap external bill request leaves shared cooldown understandable", async ({ isolated }) => {
  const { page, v, orders, alert, bill, request, row, counts, refresh, dialog } = await overlapVisit(isolated)
  v.command = (r) => r.fulfill({ status: 429, headers: { "Retry-After": "8" }, json: {} })
  await bill()
  await request.click()
  await expect(alert).toContainText("Please wait")
  v.requested = true
  await refresh.click()
  await expect(alert).toHaveCount(0)
  await orders()
  await expect(dialog.getByText(/Please wait/)).toHaveCount(1)
  await expect(row.getByRole("button")).toBeDisabled()
  await page.clock.fastForward(8000)
  await expect(row.getByRole("button")).toBeEnabled()
  await expect(dialog.getByText(/Please wait/)).toHaveCount(0)
  counts(1, 2)
})

async function receiptTransfer(isolated, close, lang = "en", width = 375, sibling) {
  const v = visitFixture(1)
  const { page, dialog, items } = await visitPage(isolated, v, lang, width, 820)
  await freezeVisit(page)
  const posts = []
  await page.route("**/api/dine-in/orders", (r) => {
    posts.push(r.request().method())
    return r.fulfill({ status: 201, headers: { [visitHeader]: initialVisit }, json: cartReceipt })
  })
  const nav = page.locator("nav.fixed button")
  await expect(nav).toHaveCount(3)
  await items.nth(1).getByRole("button").last().click()
  await expect(nav.first()).toContainText("(1)")
  await nav.first().click()
  await dialog.locator("[data-cart-footer] button").last().click()
  const link = dialog.locator("a[href^='/track/']").first()
  await expect(link).toBeVisible()
  await expect(dialog.locator("nav button")).toHaveCount(3)
  if (sibling?.ack) {
    await visitButton(dialog,"I saved the tracking link").click()
    await expect(dialog.getByText(/Retry details were removed/)).toBeVisible()
  }
  if (close) {
    await page.keyboard.press("Escape")
    await page.clock.runFor(300)
    await expect(dialog).toBeHidden()
  }
  if (sibling) await sibling.run(page)
  v.state = "other"
  const reads = v.reads.length
  await page.evaluate(() => {
    window.dispatchEvent(new Event("offline"))
    window.dispatchEvent(new Event("online"))
  })
  await expect.poll(() => v.reads.length).toBe(reads + 1)
  if (sibling?.expectHidden) {
    await expect(nav).toHaveCount(2)
    await nav.first().press("Enter")
    await expect(dialog.locator("nav button")).toHaveCount(2)
    await expect(dialog.locator("a[href*='/track/']")).toHaveCount(0)
    return { v, page, dialog, link, posts, nav }
  }
  await expect(nav).toHaveCount(3, { timeout: 2000 })
  await page.clock.fastForward(3100)
  if (close) {
    await nav.first().press("Enter")
  }
  await expect(dialog.locator("nav button")).toHaveCount(3, { timeout: 2000 })
  await expect(link).toBeVisible()
  return { v, page, dialog, link, posts, nav }
}

for (const ack of [false,true]) test("sibling refusal preserves private receipt, acknowledged " + ack, async ({ isolated }) => {
  let peer
  let refusals = 0
  const {dialog,link,posts,v,nav} = await receiptTransfer(isolated,true,"en",375,{
    ack,
    async run(page) {
      await expect.poll(() => readPrimary(page,tokenA)).toBeNull()
      await page.evaluate(() => {
        window.slotChanges = []
        window.addEventListener("storage", e => {
          if (e.key?.startsWith("tabletap:dine-in-pending:v2:")) window.slotChanges.push(e.newValue ? JSON.parse(e.newValue).state : null)
        })
      })
      peer = await discovery(isolated,"en",375,820,"normal","/browser-test/discovery")
      await peer.page.route("**/api/dine-in/orders", route => {
        refusals++
        return route.fulfill({status:400,json:{code:"invalid_selection"}})
      })
      const cart = peer.page.locator("nav.fixed button").first()
      await expect(cart).toBeVisible()
      await peer.items.nth(1).getByRole("button").last().click()
      await expect(cart).toContainText("(1)")
      await cart.click()
      await peer.dialog.locator("[data-cart-footer] button").last().click()
      await expect(peer.dialog.getByText(/A dish or option may no longer be available/)).toBeVisible()
      await expect.poll(() => page.evaluate(() => window.slotChanges)).toEqual(["pending","cleanup",null])
      assert.equal(await readPrimary(page,tokenA),null)
      await expect(peer.dialog.locator("a[href*='/track/']")).toHaveCount(0)
    }
  })
  await expect(link).toBeVisible()
  await peer.page.reload()
  await expect(peer.page.locator("nav.fixed button")).toHaveCount(2)
  await expect(peer.page.locator("a[href*='/track/']")).toHaveCount(0)
  v.visitTag = "2".repeat(64)
  v.rounds[0].time = cartReceipt.createdAt + 10000
  await visitButton(dialog,"Orders").click()
  await visitButton(dialog,"Refresh status").click()
  await expect(nav).toHaveCount(2)
  assert.equal(refusals,1)
  assert.deepEqual(posts,["POST"])
  isolated.assertIsolated()
})

for (const accepted of [false,true]) test("sibling replacement protects receipt and retry state, accepted " + accepted, async ({isolated}) => {
  let attempts = 0
  const {page,posts} = await receiptTransfer(isolated,true,"en",375,{
    ack:true,
    expectHidden:true,
    async run(owner) {
      await expect.poll(() => readPrimary(owner,tokenA)).toBeNull()
      const peer = await discovery(isolated,"en",375,820,"normal","/browser-test/discovery")
      await peer.page.route("**/api/dine-in/orders", route => {
        attempts++
        return accepted ? route.fulfill({status:201,json:{...cartReceipt,orderId:secondOrderId}}) : route.abort()
      })
      const cart = peer.page.locator("nav.fixed button").first()
      await expect(cart).toBeVisible()
      await peer.items.nth(1).getByRole("button").last().click()
      await expect(cart).toContainText("(1)")
      await cart.click()
      await peer.dialog.locator("[data-cart-footer] button").last().click()
      if (accepted) {
        await expect(peer.dialog.getByRole("heading",{name:"Order received"})).toBeVisible()
        await peer.page.keyboard.press("Escape")
        await expect.poll(() => readPrimary(owner,tokenA)).toBeNull()
      } else {
        await expect(visitButton(peer.dialog,"Retry the same order")).toBeVisible()
        await expect(visitButton(peer.dialog,"Place dine-in order")).toHaveCount(0)
      }
      await peer.page.close()
    }
  })
  if (!accepted) assert.ok(await readPrimary(page,tokenA))
  assert.equal(attempts,1)
  assert.deepEqual(posts,["POST"])
  isolated.assertIsolated()
})

test("successor visit retires private receipt on page two", async ({ isolated }) => {
  const {v,dialog,nav,posts} = await receiptTransfer(isolated,true,"en",375,{ack:true,run:async () => {}})
  await visitButton(dialog,"Orders").click()
  v.rounds = visitFixture(12).rounds
  await visitButton(dialog,"Refresh status").click()
  await visitButton(dialog,"Later").click()
  await expect(dialog.locator("article")).toHaveCount(2)
  await expect(nav).toHaveCount(3)
  v.visitTag = ""
  await visitButton(dialog,"Refresh status").click()
  await expect(nav).toHaveCount(2)
  v.visitTag = initialVisit
  await visitButton(dialog,"Refresh status").click()
  await expect(nav).toHaveCount(3)
  v.visitTag = "2".repeat(64)
  v.rounds[10].items[0].name = "Successor"
  await visitButton(dialog,"Refresh status").click()
  await expect(dialog.locator("article").first()).toContainText("Successor")
  assert.equal(v.reads.at(-1),1)
  await expect(nav).toHaveCount(2)
  await expect(dialog.locator("a,article button")).toHaveCount(0)
  // Even an older snapshot cannot restore a retired shortcut.
  v.visitTag = initialVisit
  await visitButton(dialog,"Earlier").click()
  await expect(dialog.locator("article")).toHaveCount(10)
  await expect(nav).toHaveCount(2)
  await expect(dialog.locator("a,article button")).toHaveCount(0)
  assert.deepEqual(posts,["POST"])
  isolated.assertIsolated()
})

test("a released private receipt expires when the next party replaces the bill", async ({ isolated }) => {
  const {v,dialog,nav,posts} = await receiptTransfer(isolated,true)
  v.visitTag = "2".repeat(64)
  v.rounds[0].time = cartReceipt.createdAt + 10000
  await visitButton(dialog,"Orders").click()
  await visitButton(dialog,"Refresh status").click()
  await expect(nav).toHaveCount(2)
  await expect(dialog.locator("a[href*='/track/']")).toHaveCount(0)
  assert.deepEqual(posts,["POST"])
  isolated.assertIsolated()
})

for (const close of [true, false]) {
  test("F3 private transfer drawer closed " + close, async ({ isolated }) => {
    const { v, page, dialog, link, posts, nav } = await receiptTransfer(isolated, close)
    await expect(dialog.locator("nav button").first()).toHaveText("Receipt")
    await expect(dialog).toContainText("This receipt is private")
    await expect(dialog).not.toContainText("Your cart is saved")
    await expect(dialog.locator("textarea,footer")).toHaveCount(0)
    await expect(
      dialog.getByRole("button", { name: /Place dine|Order something else|Retry the same/ })
    ).toHaveCount(0)
    await page.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (url) => {
            window.saved = url
          },
        },
      })
      Object.defineProperty(navigator, "share", {
        value: async ({ url }) => {
          window.shared = url
        },
      })
    })
    await visitButton(dialog, "Copy tracking link").click()
    await dialog.getByRole("button", { name: /Share tracking/ }).click()
    assert.ok(await link.evaluate((a) => window.saved === a.href && window.shared === a.href && !!a.hash))
    await visitButton(dialog, "Orders").click()
    await expect(dialog.locator("article button,a")).toHaveCount(0)
    await visitButton(dialog, "Bill").click()
    await expect(visitButton(dialog, "Request bill")).toHaveCount(0)
    await expect(dialog).not.toContainText("Your unsent items")
    await visitButton(dialog, "Receipt").click()
    const ack = visitButton(dialog, "I saved the tracking link")
    if (!close) {
      await page.evaluate(() => {
        const write = Storage.prototype.setItem
        Storage.prototype.setItem = function (key, value) {
          if (key.startsWith("tabletap:dine-in-pending:") && JSON.parse(value).state === "completed") {
            Storage.prototype.setItem = write
            throw new DOMException("blocked", "QuotaExceededError")
          }
          return write.call(this, key, value)
        }
      })
      await ack.click()
      await expect(dialog.getByRole("alert")).toContainText("couldn’t record")
      await expect(link).toBeVisible()
    } else {
      assert.equal(await readPrimary(page,tokenA),null)
    }
    await ack.click()
    if (close) assert.equal(await readPrimary(page,tokenA),null)
    await expect(dialog.locator("nav button")).toHaveCount(2)
    await expect(link).toHaveCount(0)
    await expect(visitButton(dialog, "Bill")).toHaveAttribute("aria-current", "page")
    await expect(dialog.getByRole("heading", { name: "Bill", exact: true })).toBeFocused()
    await page.keyboard.press("Escape")
    await page.clock.runFor(300)
    await expect(dialog).toBeHidden()
    await expect(nav).toHaveCount(2)
    assert.deepEqual(posts, ["POST"])
    assert.equal(v.commands.length, 0)
  })
}

function insertEarlier(v, status, count = 1) {
  const earlier = Array.from({ length: count }, (_, i) => ({
    ...v.rounds[5],
    status,
    time: v.rounds[0].time - count + i + 1,
  }))
  v.rounds.unshift(...earlier)
  if (status === "confirmed") v.accepted += count * 12500
  v.rounds.forEach((round, i) => {
    round.number = i + 1
  })
}

for (const status of ["cancelled", "confirmed"]) {
  test("F3 identity equal time insertion " + status, async ({ isolated }) => {
    const { v, dialog, orders, cancel, alert, refresh, counts } = await overlapVisit(isolated)
    await orders()
    await cancel()
    await expect(alert).toContainText("order 1 ")
    insertEarlier(v, status)
    await refresh.click()
    await expect(dialog.locator("article").nth(1).getByRole("button")).toBeVisible()
    await expect(alert).toContainText("Cancellation of order 2 ", { timeout: 1500 })
    const buttons = dialog.locator("article").nth(1).getByRole("button")
    await buttons.first().click()
    await buttons.last().click()
    await expect(refresh).toBeEnabled()
    counts(2, 3)
    assert.deepEqual(v.commands[0], v.commands[1])
  })
}

async function freezeVisit(page) {
  const now = new Date("2026-12-16T14:00:00Z")
  await page.clock.install({ time: now })
  await page.clock.pauseAt(new Date(now.getTime() + 60000))
  await page.reload()
  await expect(page.locator("nav.fixed")).toBeVisible()
}

test("F3 identity two pending rounds move across a page and resolve separately", async ({ isolated }) => {
  const { v, orders, dialog, cancel, seventh, alert, refresh, counts } = await overlapVisit(isolated)
  await orders()
  await cancel()
  await expect(alert).toContainText("order 1 ")
  await seventh()
  await expect(alert).toContainText(/1.*7/)
  insertEarlier(v, "cancelled", 10)
  await refresh.click()
  await expect(alert).toContainText("A cancellation is unconfirmed")
  await expect(alert).not.toContainText(/order [17]/)
  await visitButton(dialog, "Later").click()
  await expect(alert).toContainText(/11.*17/)
  v.rounds[16].status = "cancelled"
  delete v.rounds[16].cancel
  v.pending -= 12500
  await refresh.click()
  await expect(alert).toContainText("order 11 ")
  await cancel()
  await expect(refresh).toBeEnabled()
  assert.deepEqual(v.commands[0], v.commands[2])
  v.rounds[10].status = "cancelled"
  delete v.rounds[10].cancel
  v.pending = 0
  await refresh.click()
  await expect(alert).toHaveCount(0)
  counts(3, 7)
})

test("F3 identity ambiguous terminal after insert never proves a result", async ({ isolated }) => {
  const { v, orders, cancel, alert, refresh, counts } = await overlapVisit(isolated)
  await orders()
  await cancel()
  await expect(alert).toContainText("order 1 ")
  resolveRound(v, "cancelled")
  insertEarlier(v, "confirmed")
  await refresh.click()
  await expect(alert).toContainText("A cancellation is unconfirmed")
  await expect(alert).not.toContainText(/order 1|has changed/)
  counts(1, 2)
})

test("F3 private fresh owner has no previous receipt and sees only the replacement visit", async ({
  isolated,
  browser,
}) => {
  const original = await receiptTransfer(isolated, false)
  const replacement = await createBrowserSession(browser)
  try {
    const v = visitFixture(1)
    v.claim = "b".repeat(64)
    const { page, dialog } = await visitPage(replacement, v)
    await freezeVisit(page)
    await expect(page.locator("nav.fixed button").first()).toHaveText("Cart")
    await visitButton(page, "Orders").click()
    await expect(dialog.locator("article")).toHaveCount(1)
    await expect(dialog.locator("a[href*='/track/']")).toHaveCount(0)
    await expect(visitButton(dialog, "Receipt")).toHaveCount(0)
    assert.equal(v.commands.length, 0)
    assert.equal(replacement.requests.length, 0)
    await expect(original.link).toBeVisible()
    original.v.rounds = visitFixture(1).rounds
    original.v.rounds[0].items[0].name = "New party"
    await visitButton(original.dialog, "Orders").click()
    await visitButton(original.dialog, "Refresh status").click()
    await expect(original.dialog.locator("article")).toContainText("New party")
    await expect(original.dialog.locator("a,article button")).toHaveCount(0)
    assert.deepEqual(original.posts, ["POST"])
    assert.equal(original.v.commands.length, 0)
  } finally {
    await replacement.context.close()
  }
})

const paidScreens = [
  ["en", 320, 720],
  ["fr", 320, 720],
  ["ar", 320, 720],
  ["en", 375, 820],
  ["fr", 375, 820],
  ["ar", 375, 820],
  ["ar", 390, 844],
  ["fr", 430, 900],
  ["en", 768, 1024],
  ["en", 1023, 768],
  ["ar", 1024, 768],
  ["en", 1025, 768],
  ["fr", 1280, 860],
  ["en", 1440, 940],
  ["en", 568, 270],
  ["fr", 320, 720, 2],
]
async function completion(isolated, lang = "en", w = 375, h = 820, scale = 1) {
  const flow = {
    state: { state: "available", paid: true, restart: "e".repeat(64), session: null },
    reads: 0,
    restarts: 0,
  }
  await isolated.context.route("**/api/dine-in/context", (r) => {
    assert.equal(r.request().method(), "POST")
    if (r.request().postDataJSON().restart) {
      assert.equal(r.request().postDataJSON().restart, flow.state.restart)
      flow.restarts++
      if (flow.respond) return flow.respond(r)
    } else flow.reads++
    return r.fulfill({ json: flow.state })
  })
  const { page, dialog } = await discovery(isolated, lang, w, h, "normal", "/browser-test/discovery")
  const now = new Date("2026-12-16T14:00:00Z")
  await page.clock.install({ time: now })
  await page.clock.pauseAt(new Date(now.getTime() + 60000))
  await page.reload()
  if (scale === 2) await page.evaluate(() => (document.documentElement.style.fontSize = "32px"))
  const opener = page.locator("button.fixed")
  await opener.press("Enter")
  await page.clock.runFor(300)
  await expect(dialog).toBeVisible()
  const close = dialog.getByRole("button", {
    name: { en: "Close", fr: "Fermer", ar: "إغلاق" }[lang],
    exact: true,
  })
  const again = dialog.getByRole("button", {
    name: { en: "Order again", fr: "Commander à nouveau", ar: "اطلب مجددًا" }[lang],
    exact: true,
  })
  await expect(again).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  return { flow, page, dialog, opener, again, close }
}

test("F4 single flight across mixed activations and dismissal", async ({ isolated }) => {
  const { flow, page, dialog, opener, again, close } = await completion(isolated)
  const gate = Promise.withResolvers()
  flow.respond = async (r) => {
    await gate.promise
    return r.abort()
  }
  await again.press("Enter")
  await expect.poll(() => flow.restarts).toBe(1)
  await again.evaluate((b) => b.click())
  await close.press("Enter")
  await page.clock.runFor(300)
  await opener.press("Enter")
  await page.clock.runFor(300)
  try {
    await expect(again).toBeDisabled({ timeout: 1000 })
  } finally {
    gate.resolve()
  }
  await expect(again).toBeEnabled()
  await expect(dialog.getByRole("alert")).toHaveCount(0)
  assert.equal(flow.restarts, 1)
})
test("F4 restart failure is scoped to the open confirmation", async ({ isolated }) => {
  const { flow, page, dialog, opener, again } = await completion(isolated)
  flow.respond = (r) => r.abort()
  await again.press("Enter")
  await expect(dialog.getByRole("alert")).toBeVisible()

  await page.keyboard.press("Escape")
  await page.clock.runFor(300)
  await page.getByRole("combobox").selectOption("fr")
  await opener.press("Enter")
  await page.clock.runFor(300)
  await expect(dialog).toContainText("Paiement")
  await expect(dialog.getByRole("alert")).toHaveCount(0, { timeout: 1000 })
  assert.equal(flow.restarts, 1)
})
test("F4 malformed restart cannot replace proof or announce success", async ({ isolated }) => {
  const { flow, dialog, again } = await completion(isolated)
  flow.respond = (r) => r.fulfill({ json: { paid: true } })
  await again.press("Enter")
  await expect(dialog.getByRole("alert")).toBeVisible({ timeout: 1500 })
  await expect(again).toBeEnabled()
  assert.equal(flow.restarts, 1)
})
for (const args of paidScreens) {
  const [lang, w, , scale] = args
  test("F4 reachable localized actions " + lang + w + (scale ? " enlarged" : ""), async ({ isolated }) => {
    const { page, dialog, close, again, flow, opener } = await completion(isolated, ...args)
    const saved = () => page.evaluate(() => JSON.stringify(localStorage))
    const before = await saved(),
      reads = flow.reads
    await expect(dialog).toHaveAccessibleName(await dialog.locator("h2").innerText())
    await expect(dialog.locator("[data-modal-inner]")).toBeFocused()
    await expect(dialog.locator("button")).toHaveCount(2)
    await expect(dialog.locator(".money,article,a")).toHaveCount(0)
    await expectPaymentGeometry(page, dialog)
    await noPageOverflow(page)
    assert.equal(await dialog.evaluate((d) => d.scrollWidth - d.clientWidth), 0)
    for (const [key, target] of [
      ["Tab", close],
      ["Tab", again],
      ["Shift+Tab", close],
      ["Shift+Tab", again],
    ]) {
      await page.keyboard.press(key)
      await page.clock.runFor(40)

      await expect(target).toBeFocused()
      const rect = await target.boundingBox()
      assert.ok(rect.height >= 44 && rect.width >= 44)
      await expect(target).toBeInViewport({ ratio: 0.99 })
    }
    await page.keyboard.press("Escape")
    await page.clock.runFor(400)
    await expect(opener).toBeFocused()
    assert.equal(await saved(), before)
    assert.equal(flow.reads, reads)
    assert.equal(flow.restarts, 0)
    assert.equal(isolated.requests.length, 0)
  })
}
const freshTable = { state: "available", orderingEnabled: true, claim: "a".repeat(64) }
test("F4 backdrop then rapid restart gets one fresh context without checkout", async ({ isolated }) => {
  const { page, flow, opener, dialog, again } = await completion(isolated, "en", 1280, 860)
  await page.mouse.click(6, 10)
  await page.clock.runFor(400)
  await expect(dialog).toHaveCount(0)
  assert.equal(flow.restarts, 0)

  await opener.press("Enter")
  await page.clock.runFor(300)
  flow.respond = (r) => r.fulfill({ json: freshTable })
  await doublePress(again)
  await expect(page.getByRole("button", { name: "Add Shakshuka" })).toBeVisible()
  await page.clock.runFor(400)
  await expect(dialog).toHaveCount(0)
  assert.equal(flow.restarts, 1)
  assert.equal(isolated.requests.length, 0)
  assert.ok(await page.evaluate(() => document.activeElement.closest("#menu") !== null))
})
test("F4 throttled restart respects backoff and requires another activation", async ({ isolated }) => {
  const { page, flow, again, dialog } = await completion(isolated, "fr", 320, 720)
  flow.respond = (r) => r.fulfill({ status: 429, headers: { "Retry-After": "6" }, json: {} })
  await again.press("Enter")
  await expect(dialog.getByRole("alert")).toContainText("paiement")

  await page.clock.runFor(3000)
  await again.press("Enter")
  await expect(dialog.getByRole("alert")).toHaveCount(1)
  await page.clock.runFor(6200)
  assert.equal(flow.restarts, 1)
  flow.respond = (r) => r.fulfill({ json: freshTable })
  await again.press("Enter")
  await expect(page.locator("#menu article").first().locator("button")).toHaveCount(2)
  await page.clock.runFor(400)
  await expect(dialog).toHaveCount(0)
  assert.equal(flow.restarts, 2)
  assert.equal(isolated.requests.length, 0)
})
test("F4 offline and reconnect with explicit restart", async ({ isolated }) => {
  const { page, flow, again, dialog } = await completion(isolated, "ar", 375, 820)
  await isolated.context.setOffline(true)
  await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(false)
  await again.press("Enter")
  await expect(dialog.getByRole("alert")).toContainText("الدفع")

  assert.equal(flow.restarts, 0)
  const baseline = flow.reads
  await isolated.context.setOffline(false)
  await expect.poll(() => flow.reads).toBe(baseline + 1)
  flow.respond = (r) => r.fulfill({ json: freshTable })
  await again.press("Enter")
  await expect(page.locator("#menu article").first().locator("button")).toHaveCount(2)
  await page.clock.runFor(400)
  await expect(dialog).toHaveCount(0)
  assert.equal(flow.restarts, 1)
  assert.equal(isolated.requests.length, 0)
})
test("F4 replacement during restart offers only current read-only work", async ({ isolated }) => {
  const { page, flow, again, dialog } = await completion(isolated)
  const gate = Promise.withResolvers()
  flow.respond = async (r) => {
    await gate.promise
    const v = visitFixture(1)
    return r.fulfill({
      json: {
        state: "other",
        session: {
          count: 1,
          page: 0,
          accepted: 0,
          pending: v.pending,
          requested: false,
          rounds: [{ ...v.rounds[0], cancel: undefined }],
        },
      },
    })
  }
  await again.press("Enter")
  await expect(again).toBeDisabled()

  gate.resolve()
  const nav = page.locator("nav.fixed button")
  await expect(nav).toHaveCount(2)
  await page.clock.runFor(400)
  await expect(dialog).toHaveCount(0)

  await nav.last().press("Enter")
  await page.clock.runFor(400)
  await expect(dialog).toContainText("Shakshuka")
  await expect(dialog.locator("a,textarea")).toHaveCount(0)
  await expect(dialog).not.toContainText("Payment received")

  assert.equal(flow.restarts, 1)
  assert.equal(isolated.requests.length, 0)
})
test("F4 delayed response after table navigation cannot change the new table", async ({ isolated }) => {
  const { page, flow, again, dialog } = await completion(isolated)
  const gate = Promise.withResolvers()
  flow.respond = async (r) => {
    await gate.promise
    return r.abort()
  }
  await again.press("Enter")
  await expect.poll(() => flow.restarts).toBe(1)
  flow.state = freshTable
  await page.goto("/browser-test/discovery?second=1")
  await expect(page.getByRole("button", { name: "Add Shakshuka" })).toBeVisible()
  gate.resolve()
  await page.clock.runFor(400)
  await expect(dialog).toHaveCount(0)
  await expect(page.locator("button.fixed")).toHaveCount(0)
  assert.equal(flow.restarts, 1)
  assert.equal(isolated.requests.length, 0)
})
test("F4 late stale-tab restart rereads the surviving draft", async ({ isolated }) => {
  const { page, flow, again, dialog } = await completion(isolated)
  const { page: a } = await discovery(isolated, "en", 375, 820, "normal", "/browser-test/discovery")
  await a.locator("button.fixed").press("Enter")
  flow.respond = (r) => r.fulfill({ json: { ...freshTable, restarted: true, submitted: false } })
  await visitButton(a, "Order again").press("Enter")
  await a.getByRole("button", { name: "Add Iced latte" }).press("Enter")
  await expect(a.locator("button.fixed")).toBeVisible()
  const gate = Promise.withResolvers()
  flow.respond = async (r) => {
    await gate.promise
    return r.fulfill({ json: freshTable })
  }
  await again.press("Enter")
  await expect.poll(() => flow.restarts).toBe(2)
  const before = await page.evaluate(() => JSON.stringify(localStorage))
  gate.resolve()
  await expect(page.locator("button.fixed")).toBeVisible()
  await page.clock.runFor(300)
  await page.locator("button.fixed").press("Enter")
  await page.clock.runFor(300)
  await expect(dialog).toContainText("Iced latte")
  assert.equal(await page.evaluate(() => JSON.stringify(localStorage)), before)

  assert.equal(flow.restarts, 2)
  assert.equal(isolated.requests.length, 0)
})
test("F4 transient storage loss blocks restart before requesting context", async ({ isolated }) => {
  const { page, flow, dialog, again } = await completion(isolated)
  await page.evaluate(() => {
    window.restoreStorage = Object.getOwnPropertyDescriptor(window, "localStorage")
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() {
        throw Error()
      },
    })
  })
  await again.press("Enter")
  await expect(dialog.getByRole("alert")).toContainText("payment is confirmed")
  assert.equal(flow.restarts, 0)
  await page.evaluate(() => {
    Object.defineProperty(window, "localStorage", window.restoreStorage)
  })
  flow.respond = (r) => r.fulfill({ json: freshTable })
  await again.press("Enter")
  await expect(page.getByRole("button", { name: "Add Shakshuka" })).toBeVisible()
  assert.equal(flow.restarts, 1)
  assert.equal(isolated.requests.length, 0)
})
test("F4 long backoff keeps paid acknowledgement across a suppressed poll", async ({ isolated }) => {
  const { page, flow, dialog, again } = await completion(isolated)
  const reads = flow.reads
  flow.respond = (r) => r.fulfill({ status: 429, headers: { "Retry-After": "60" }, json: {} })
  await again.press("Enter")
  await expect(dialog.getByRole("alert")).toContainText("payment is confirmed")
  await page.clock.runFor(16000)
  await expect(again).toBeVisible({ timeout: 1200 })
  assert.equal(flow.reads, reads)
  assert.equal(flow.restarts, 1)
  assert.equal(isolated.requests.length, 0)
})

registerQuality({ test, expect, discovery, workspace, historyFixture, baseURL, firstOrderId, trackingToken })
registerAcceptance({ test, expect, baseURL, discovery, visitFixture, visitPage, completion, workspace, serviceQueue, historyFixture })
registerResilience({ test, expect, discovery, cartFixture, cartDish, cartReceipt, visitFixture, visitPage, completion })
if (process.env.CLICKMENU_G1_AUDIT === "1" || process.env.CLICKMENU_G2 === "matrix" || process.env.CLICKMENU_G3 === "matrix") {
  registerAudit({
    test, expect, serviceQueue, discovery, workspace, menuService, historyFixture, settingsFixture,
    cartFixture, pair, baseURL, firstOrderId, trackingToken, visitFixture, visitPage,
  })
}

test("H2A older unlocked QR saves cannot replace visit edits", async ({ isolated }) => {
  const old = await newPage(isolated);
  const current = await newPage(isolated);
  await current.getByRole("button", { name: "Add two products" }).click();
  await openCheckout(current);
  await expect(current.locator("article")).toHaveCount(2);
  // Merge-base QR-only writer replaces the whole array without the table lock.
  const key = "tabletap:dine-in-cart:v2:" + await scopedId(old, tokenA);
  await old.evaluate(key => localStorage.setItem(key, "[]"), key);
  await current.getByRole("button", { name: "Place dine-in order" }).click();
  await expect.poll(() => isolated.requests.length, { timeout: 3000 }).toBe(1);
  assert.deepEqual(JSON.parse(isolated.requests[0].body).items.map(i => i.productId), ["test-product", "test-drink"]);
  isolated.assertIsolated();
});

test("H2A harness serializes rapid edits, decrement and removal before checkout", async ({ isolated }) => {
  const page = await newPage(isolated);
  await page.getByRole("button", { name: "Add two products" }).click();
  await openCheckout(page);
  const button = name => page.getByRole("button", { name });
  await button(/Increase/).first().evaluate(b => { b.click(); b.click(); });
  await expect(page.locator("article output").first()).toHaveText("3");
  await button(/Decrease/).first().click();
  await button(/Remove/).last().click();
  await expect(page.locator("article output")).toHaveText(["2"]);
  await button("Place dine-in order").click();
  await expect.poll(() => isolated.requests.length, { timeout: 3000 }).toBe(1);
  assert.deepEqual(JSON.parse(isolated.requests[0].body).items, [{ ...item, quantity: 2 }]);
  await expect(page.getByRole("heading", { name: "Order received", exact: true })).toBeVisible();
  assert.equal(isolated.requests.length, 1);
  isolated.assertIsolated();
});

for (const fault of ["write", "read", "unavailable", "malformed", "optional"]) {
  test(`H2A accepted receipt survives ${fault} storage failure`, async ({ isolated }) => {
    const page = await newPage(isolated);
    await openCheckout(page, { addItem: true });
    const gate = Promise.withResolvers();
    isolated.setResponder(async () => {
      await gate.promise;
      return { status: 201, body: { orderId: firstOrderId, trackingToken, status: "pending", createdAt: 1800000000000 } };
    });
    const sent = isolated.nextRequest();
    await page.getByRole("button", { name: "Place dine-in order" }).click();
    const request = await sent;
    const frozen = await readPrimary(page, tokenA);
    assert.ok(frozen.idempotencyKey === request.key && frozen.payloadJson === request.body);
    await page.evaluate(mode => {
      const key = Object.keys(localStorage).find(k => k.startsWith("tabletap:dine-in-cart:"));
      const descriptor = Object.getOwnPropertyDescriptor(window, "localStorage");
      const storage = localStorage;
      const { setItem, getItem } = Storage.prototype;
      window.failures = 0;
      const blocked = () => { window.failures++; throw new DOMException("blocked"); };
      window.recover = () => {
        Object.assign(Storage.prototype, { setItem, getItem });
        if (mode === "unavailable") Object.defineProperty(window, "localStorage", descriptor);
      };
      if (mode === "unavailable") Object.defineProperty(window, "localStorage", {
        configurable: true, get: blocked,
      });
      if (mode === "malformed") storage.setItem(key, "{");
      Storage.prototype.getItem = function(k) {
        if (mode === "read" && k === key) blocked();
        return getItem.call(this, k);
      };
      Storage.prototype.setItem = function(k, v) {
        if ((mode === "write" && k === key) || (mode === "optional" && /order-tracking|dine-in-orders/.test(k)))
          blocked();
        return setItem.call(this, k, v);
      };
    }, fault);
    gate.resolve();
    const link = page.getByRole("link", { name: "Track this order" });
    await expect(link).toBeVisible({ timeout: 3000 });
    const valid = async () => assert.ok(await link.getAttribute("href") === "/track/" + firstOrderId + "#" + trackingToken);
    await valid();
    const ack = page.getByRole("button", { name: "I saved the tracking link" });
    if (fault !== "optional" && fault !== "malformed") {
      for (let i = 0; i < 2; i++) {
        // The alert can already be visible. Wait for this attempt's storage
        // access inside the lock before restoring writes or clicking again.
        const before = await page.evaluate(() => window.failures);
        await ack.click();
        await expect.poll(() => page.evaluate(() => window.failures)).toBeGreaterThanOrEqual(
          before + (fault === "unavailable" ? 2 : 1),
        );
        await expect(page.getByRole("alert")).toContainText("couldn’t record");
        await valid();
      }
      await page.evaluate(() => window.recover());
      const retained = await readPrimary(page, tokenA);
      assert.ok(retained.idempotencyKey === request.key && retained.payloadJson === request.body);
    }
    await ack.click();
    await expect(page.getByText(/Retry details were removed/)).toBeVisible();
    assert.equal((await readPrimary(page, tokenA)).orderId, firstOrderId);
    if (fault !== "malformed") {
      assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem(
        Object.keys(localStorage).find(k => k.startsWith("tabletap:dine-in-cart:")),
      )).items), []);
    }
    await page.getByRole("button", { name: "Order something else" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await openCheckout(page);
    await expect(page.locator("article")).toHaveCount(0);
    assert.equal(isolated.requests.length, 1);
    isolated.assertIsolated();
  });
}

test("H2A queued sibling additions survive failed cleanup and explicit next round", async ({ isolated }) => {
  const page = await newPage(isolated);
  const sibling = await newPage(isolated);
  await openCheckout(page, { addItem: true });
  const gate = Promise.withResolvers();
  isolated.setResponder(async (_, index) => {
    await gate.promise;
    return { status: 201, body: {
      orderId: index ? secondOrderId : firstOrderId, trackingToken, status: "pending", createdAt: 1800000000000,
    } };
  });
  const sent = isolated.nextRequest();
  await page.getByRole("button", { name: "Place dine-in order" }).click();
  const first = await sent;
  await blockCartWrites(page);
  await sibling.getByRole("button", { name: "Add two products" }).click();
  gate.resolve();
  await expect(page.getByRole("alert")).toContainText("couldn’t record");
  const key = "tabletap:dine-in-cart:visit:" + await scopedId(page, tokenA);
  const quantities = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)).items.map(i => i.quantity), key);
  await expect.poll(quantities).toEqual([2, 1]);
  const more = page.getByRole("button", { name: "Order something else" });
  await more.click();
  await expect.poll(() => page.evaluate(() => window.blockedWrites)).toBe(2);
  await page.evaluate(() => (window.allowCart = true));
  await more.click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  assert.deepEqual(await quantities(), [1, 1]);
  assert.equal(isolated.requests.length, 1);
  await openCheckout(page);
  await expect(page.locator("article output")).toHaveText(["1", "1"]);
  await submitOrder(page);
  assert.equal(isolated.requests.length, 2);
  assert.ok(first.key !== isolated.requests[1].key);
  assert.deepEqual(JSON.parse(isolated.requests[1].body).items, [item, { ...item, productId: "test-drink" }]);
  isolated.assertIsolated();
});

for (const recovery of ["second tab", "reload", "storage restored"]) {
  test(`H2A visit cutover protects the next round after ${recovery}`, async ({ isolated }) => {
    const token = "D".repeat(43);
    const first = await newPage(isolated, token);
    const other = await newPage(isolated, token);
    const pending = page => page.getByTestId("pending-state");
    await expect(pending(other)).toHaveText("none");
    await openCheckout(first, { addItem: true });
    const cartKey = "tabletap:dine-in-cart:visit:" + await scopedId(first, token);
    const draft = () => first.evaluate(key => {
      const { items, consumed, reserved } = JSON.parse(localStorage.getItem(key));
      return { quantities: items.map(i => i.quantity), consumed: !!consumed, reserved: !!reserved };
    }, cartKey);
    // Drop the response only after the synthetic server has committed its receipt.
    await first.evaluate(() => {
      const send = window.fetch;
      window.fetch = async (...args) => {
        const response = await send(...args);
        if (response.url.endsWith("/browser-test/order-mock") && response.status === 201) {
          window.fetch = send;
          window.lostAcceptedResponse = true;
          throw new TypeError("lost response");
        }
        return response;
      };
    });
    await first.getByRole("button", { name: "Place dine-in order" }).click();
    const retry = page => page.getByRole("button", { name: "Retry the same order" });
    await expect(retry(first)).toBeEnabled();
    assert.equal(await first.evaluate(() => window.lostAcceptedResponse), true);
    await expect(pending(other)).toHaveText("retryable");
    const frozen = await readPrimary(first, token);
    assert.equal(isolated.requests.length, 1);
    assert.ok(frozen.idempotencyKey === isolated.requests[0].key && frozen.payloadJson === isolated.requests[0].body);
    assert.deepEqual(await draft(), { quantities: [1], consumed: false, reserved: true });

    const replay = recovery === "reload" ? first : other;
    if (recovery === "reload") {
      await first.reload();
      await expect(pending(first)).toHaveText("retryable");
    }
    if (recovery === "storage restored") {
      await other.getByRole("button", { name: "Add two products" }).click();
      await expect.poll(async () => (await draft()).quantities).toEqual([2, 1]);
      await blockCartWrites(other);
    }
    await openCheckout(replay);
    await retry(replay).click();
    const ack = replay.getByRole("button", { name: "I saved the tracking link" });
    await expect(ack).toBeVisible();
    assert.equal(isolated.requests.length, 2);
    assert.ok(isolated.requests.every(r => r.key === frozen.idempotencyKey && r.body === frozen.payloadJson));
    if (recovery === "storage restored") {
      await ack.click();
      await expect.poll(() => other.evaluate(() => window.blockedWrites)).toBe(2);
      assert.equal((await readPrimary(first, token)).state, "pending");
      await first.reload();
      await expect(pending(first)).toHaveText("retryable");
      await other.evaluate(() => (window.allowCart = true));
    }
    await ack.click();
    await expect(pending(first)).toHaveText("completed");
    await expect(pending(other)).toHaveText("completed");
    assert.deepEqual(await readPrimary(first, token), { version: 2, state: "completed", orderId: firstOrderId });
    const remaining = recovery === "storage restored" ? [1, 1] : [];
    assert.deepEqual(await draft(), { quantities: remaining, consumed: true, reserved: false });
    if (recovery !== "second tab") {
      await first.reload();
      await expect(pending(first)).toHaveText("completed");
      await openCheckout(first);
    }
    await first.getByRole("button", { name: "Order something else" }).click();
    await expect(first.getByRole("dialog")).toHaveCount(0);
    assert.equal(await readPrimary(first, token), null);
    await openCheckout(first);
    await expect(first.locator("article output")).toHaveText(remaining.map(String));
    assert.equal(isolated.requests.length, 2);
    if (remaining.length) {
      await submitOrder(first);
      assert.equal(isolated.requests.length, 3);
      assert.ok(isolated.requests[2].key !== frozen.idempotencyKey);
      assert.deepEqual(JSON.parse(isolated.requests[2].body).items, [item, { ...item, productId: "test-drink" }]);
    } else {
      await expect(first.getByRole("button", { name: "Place dine-in order" })).toHaveCount(0);
    }
    isolated.assertIsolated();
  });
}

// Hold recovery in a real sibling tab, after warming the same registered route in both.
async function delayedDraft(isolated, lang = "en", width = 375, freeze = false) {
  const fixture = await cartFixture(isolated, [cartDish("eggs", 1, ["bread"])], { lang, width })
  const { page, trigger, dialog } = fixture
  await page.goto("/t/" + tokenA)
  await expect(trigger).toContainText("1")
  await trigger.click()
  const place = dialog.locator("[data-cart-footer] button")
  await expect(place).toBeEnabled()
  const { page: sibling } = await discovery(isolated, lang, width)
  await expect(sibling.locator("header button").first()).toContainText("1")
  const name = dialog.locator("input")
  const note = dialog.locator("textarea")
  const posts = []
  await page.route("**/api/dine-in/orders", route => {
    const request = route.request()
    posts.push({ key: request.headers()["idempotency-key"], body: request.postData() })
    if (freeze && posts.length === 1) return route.abort()
    return route.fulfill({ status: 201, json: cartReceipt })
  })
  if (freeze) {
    await name.fill("Synthetic guest")
    await note.fill("Synthetic note")
    await place.click()
    await expect(fixture.retry).toBeEnabled()
  }
  const release = await waitUntilLockHeld(sibling, tokenA)
  await page.reload()
  await expect(trigger).toContainText("1")
  await trigger.click()
  await expect(name).toBeDisabled()
  await expect(note).toBeDisabled()
  await expect(place).toBeDisabled()
  return { ...fixture, name, note, place, release, posts }
}

for (const [lang, width] of [["en", 375], ["fr", 375], ["ar", 390], ["en", 320], ["en", 1440]]) {
  test("A1 delayed checkout " + lang + width, { tag: "@workflow" }, async ({ isolated }) => {
    const { page, dialog, trigger, place, release, name, note, posts } = await delayedDraft(isolated, lang, width)
    const status = dialog.getByRole("status").filter({ hasText: { en: /Checking for/, fr: /Vérification/, ar: /التحقق/ }[lang] })
    await expect(status).toBeVisible()
    await expect(dialog).toHaveAttribute("dir", lang === "ar" ? "rtl" : "ltr")
    await expect(name).toHaveAccessibleName(/.+/)
    await expect(note).toHaveAccessibleName(/.+/)
    await workflowShot(page, "delayed-" + lang + width)
    const close = dialog.locator("header button").first()
    await close.focus()
    await release()
    await expect(name).toBeEditable()
    await expect(note).toBeEditable()
    await expect(place).toBeEnabled()
    await expect(close).toBeFocused()
    await expect(status).toHaveCount(0)
    await expect(name).toHaveAttribute("autocomplete", "name")
    await workflowShot(page, "ready-" + lang + width)
    await name.fill("Synthetic guest")
    await name.press("Tab")
    await expect(note).toBeFocused()
    await note.fill("Synthetic note")
    await page.keyboard.press("Escape")
    await expect(dialog).toBeHidden()
    await trigger.click()
    await expect(name).toHaveValue("Synthetic guest")
    await expect(note).toHaveValue("Synthetic note")
    if (lang === "en" && width === 375) {
      await Promise.all([
        page.waitForResponse(r => new URL(r.url()).pathname === "/api/dine-in/context"),
        page.evaluate(() => {
          Object.defineProperty(document, "hidden", { configurable: true, value: true })
          document.dispatchEvent(new Event("visibilitychange"))
          delete document.hidden
          document.dispatchEvent(new Event("visibilitychange"))
        }),
      ])
      await expect(name).toHaveValue("Synthetic guest")
      await expect(note).toHaveValue("Synthetic note")
      await dialog.getByRole("button", { name: /Increase/ }).click()
      await expect(dialog.locator("article output")).toHaveText("2")
      await workflowShot(page, "entered")
    }
    assert.equal(posts.length, 0)
    await place.click()
    await expect(dialog.locator('a[href^="/track/"]')).toBeVisible()
    assert.equal(posts.length, 1)
    const payload = JSON.parse(posts[0].body)
    assert.ok(posts[0].key && payload.claim && payload.tableToken === tokenA)
    assert.equal(payload.customerName, "Synthetic guest")
    assert.equal(payload.notes, "Synthetic note")
    assert.deepEqual(payload.items, [{ productId: "eggs", optionIds: ["bread"], quantity: lang === "en" && width === 375 ? 2 : 1 }])
    isolated.assertIsolated()
  })
}

test("A1 frozen attempt survives failed storage reads and explicit recovery", { tag: "@workflow" }, async ({ isolated }) => {
  const { page, dialog, retry, trigger, release, posts, open } = await delayedDraft(isolated, "en", 375, true)
  await release()
  await expect(retry).toBeEnabled()
  await expect(dialog.locator("input,textarea")).toHaveCount(0)
  assert.equal(posts.length, 1)
  await workflowShot(page, "frozen")
  await page.addInitScript(() => {
    const read = Storage.prototype.getItem
    Storage.prototype.getItem = function (key) {
      if (!window.restoreRead && key.startsWith("tabletap:dine-in-pending:"))
        throw new DOMException("Unavailable", "SecurityError")
      return read.call(this, key)
    }
  })
  await page.reload()
  await open()
  const recover = dialog.getByRole("button", { name: "Check saved attempt again" })
  await expect(recover).toBeVisible()
  await expect(dialog.getByRole("alert")).toContainText(/could not safely check/)
  await expect(dialog.locator("input,textarea")).toHaveCount(0)
  await workflowShot(page, "failure")
  await page.evaluate(() => { window.restoreRead = true })
  await recover.click()
  await expect(retry).toBeEnabled()
  assert.equal(posts.length, 1)
  await retry.click()
  await expect(dialog.getByRole("heading", { name: "Order received", exact: true })).toBeVisible()
  assert.equal(posts.length, 2)
  assert.ok(posts[0].key && posts[0].key === posts[1].key && posts[0].body === posts[1].body)
  const payload = JSON.parse(posts[1].body)
  assert.equal(payload.customerName, "Synthetic guest")
  assert.equal(payload.notes, "Synthetic note")
  await dialog.getByRole("button", { name: "Order something else" }).click()
  await expect(dialog).toBeHidden()
  await page.getByRole("button", { name: "Add Avocado toast", exact: true }).click()
  await expect(trigger).toContainText("1")
  await trigger.click()
  await expect(dialog.locator("input")).toHaveValue("")
  await expect(dialog.locator("textarea")).toHaveValue("")
  assert.equal(posts.length, 2)
  isolated.assertIsolated()
})

test("A1 failed initial coordination explains recovery and prevents editing", async ({ isolated }) => {
  const { page, trigger, dialog } = await cartFixture(isolated)
  await page.addInitScript(() => Object.defineProperty(navigator, "locks", { value: undefined }))
  await page.reload()
  await trigger.click()
  await expect(dialog.getByRole("alert")).toContainText(/coordinate the open tabs/)
  await expect(dialog.locator("input,textarea")).toHaveCount(0)
  await expect(dialog.getByRole("button", { name: "Check saved attempt again" })).toBeVisible()
  await expect(dialog.getByRole("button", { name: /Abandon saved attempt/ })).toBeVisible()
  isolated.assertIsolated()
})

test("A1 delayed previous table cannot populate a different draft", async ({ isolated }) => {
  const { page, release, trigger, posts, dialog } = await delayedDraft(isolated, "en", 375, true)
  await page.goto("/browser-test/discovery?second=1")
  await page.getByRole("button", { name: "Add Avocado toast", exact: true }).click()
  await expect(trigger).toContainText("1")
  await trigger.click()
  await expect(dialog.locator("input")).toBeEditable()
  await expect(dialog.locator("input")).toHaveValue("")
  await expect(dialog.locator("textarea")).toHaveValue("")
  await dialog.locator("textarea").fill("New table")
  await release()
  await assertLockReleased(page, tokenA)
  await expect(dialog.locator("input")).toHaveValue("")
  await expect(dialog.locator("textarea")).toHaveValue("New table")
  assert.equal(posts.length, 1)
  isolated.assertIsolated()
})

test("A1 unavailable local storage keeps checkout in explicit recovery", async ({ isolated }) => {
  const page = await isolated.context.newPage()
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", { get() { throw new DOMException("Unavailable", "SecurityError") } })
  })
  await page.goto("/browser-test/checkout/" + tokenA)
  await expect(page.getByTestId("pending-state")).toHaveText("unknown")
  await openCheckout(page)
  await expect(page.getByRole("alert")).toContainText(/could not safely check/)
  await expect(page.getByRole("button", { name: "Check saved attempt again" })).toBeVisible()
  await expect(page.locator("input,textarea")).toHaveCount(0)
  assert.equal(isolated.requests.length, 0)
  isolated.assertIsolated()
})

test("Batch D maximum menu keeps filters reachable and releases at the footer", { tag: "@workflow" }, async ({ isolated }) => {
  const { page, items, rail } = await discovery(isolated, "en", 375, 812, "maximum")
  await expect(items).toHaveCount(100)
  await expect(rail.getByRole("button")).toHaveCount(21)
  const search = page.getByRole("searchbox")
  const deep = async () => {
    await items.nth(75).evaluate(e => e.scrollIntoView({ block: "center", behavior: "instant" }))
    await expect(rail).toBeInViewport()
    await expect(search).toBeInViewport()
  }
  await deep()
  await search.pressSequentially("Plate 9")
  await expect(search).toBeFocused()
  assert.equal(await search.evaluate(el => el.selectionStart), 7)
  await expect(items.first()).toBeInViewport()
  await search.clear()
  await deep()
  await rail.getByRole("button").last().click()
  await expect(rail.getByRole("button").last()).toBeInViewport()
  await expect(items).toHaveCount(5)
  await expect(items.first()).toBeInViewport()
  await search.fill("zzz")
  await page.getByText("Clear filters").click()
  await expect(rail.getByRole("button").first()).toBeFocused()
  await deep()
  await page.getByRole("button", { name: "Vegetarian", exact: true }).click()
  await expect(items).toHaveCount(2)
  await items.first().locator("button").last().click()
  await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: "instant" }))
  await expect(search).not.toBeInViewport()
  const contacts = page.locator("footer a[aria-label]")
  await expect(contacts).toHaveCount(4)
  await expect(contacts.last()).toHaveAttribute("href", "tel:+12025550147")
  for (const link of await contacts.all()) {
    await link.focus()
    await expect(link).toBeFocused()
    await link.click({ trial: true })
  }
  await noPageOverflow(page)
  isolated.assertIsolated()
})

for (const [lang, free] of [["en", "Free"], ["fr", "Gratuit"], ["ar", "مجاني"]])
  test("Batch D free prices and paid extras " + lang, async ({ isolated }) => {
    const { items, dialog, page } = await discovery(isolated, lang, 390, 840, "maximum")
    await expect(items.nth(3).locator("button").last()).toBeDisabled()
    const water = items.nth(4)
    await expect(water.locator(".money")).toHaveText(free)
    await water.locator("button").last().click()
    const add = dialog.getByRole("button").last()
    await expect(dialog.locator(".money").first()).toHaveText(free)
    await dialog.getByRole("checkbox").last().check()
    await expect(add).toContainText(free)
    await dialog.getByRole("checkbox").first().check()
    await expect(add).toContainText(lang === "en" ? "1.500 TND" : "1,500 TND")
    await dialog.getByRole("checkbox").first().uncheck()
    await add.click()
    await page.locator("button.fixed").click()
    await expect(dialog.locator(".money").filter({ hasText: free }).first()).toBeVisible()
    await expect(dialog).toContainText("0 TND")
    isolated.assertIsolated()
  })

test("Batch D contact draft, validation, publication and clearing", async ({ isolated }) => {
  const { page, publish, server } = await settingsFixture(isolated)
  await page.goto("/staff/restaurant")
  const phone = page.locator("#profile-phone")
  const profile = page.locator("#profile-instagram")
  await profile.fill("https://instagram.com.invalid/example")
  await expect(profile).toHaveAttribute("aria-invalid", "true")
  await expect(publish).toBeDisabled()
  await profile.fill("https://instagram.com/clickmenu_demo_00000")
  await phone.fill("123")
  await expect(publish).toBeDisabled()
  await phone.fill("20 123 456")
  await publish.click()
  await expect(publish).toHaveText("Saved")
  assert.equal(server.writes[0].settings.phone, "20 123 456")
  await page.reload()
  await expect(phone).toHaveValue("20 123 456")
  await profile.clear()
  await phone.clear()
  await publish.click()
  await expect(publish).toHaveText("Saved")
  assert.equal(server.writes[1].settings.phone, "")
  assert.equal(server.writes[1].settings.instagram, "")
  assert.equal(server.catalog.settings.phone, undefined)
  assert.equal(server.catalog.settings.instagram, undefined)
  await page.reload()
  await expect(phone).toHaveValue("")
  isolated.assertIsolated()
})

test("Batch D preserves focus across short landscape and sticky reflow", async ({ isolated }) => {
  const { page, items, rail } = await discovery(isolated, "en", 375, 812, "maximum")
  const position = () => rail.evaluate(el => getComputedStyle(el.parentElement.parentElement).position)
  await items.nth(75).evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }))
  const search = page.getByRole("searchbox")
  await search.click()
  await page.setViewportSize({ width: 740, height: 230 })
  await expect.poll(position).toBe("static")
  await expect(search).toBeFocused()
  await expect(search).toBeInViewport({ ratio: 1 })
  await page.setViewportSize({ width: 375, height: 812 })
  await expect.poll(position).toBe("sticky")
  const add = items.nth(60).locator("button").last()
  await add.evaluate(el => window.scrollBy({ top: el.getBoundingClientRect().top - 32, behavior: "instant" }))
  await add.focus()
  await expect(add).toBeFocused()
  assert.ok((await add.boundingBox()).y >= await rail.evaluate(el => el.parentElement.parentElement.getBoundingClientRect().bottom))
  await noPageOverflow(page)
  isolated.assertIsolated()
})

test("Batch D keeps an already focused dish visible when pinning", { tag: "@workflow" }, async ({ isolated }) => {
  const { page, items, rail } = await discovery(isolated, "en", 375, 220, "maximum")
  const header = page.locator("[data-restaurant-header]")
  const bar = rail.locator("../..")
  const add = items.nth(60).locator("button").last()
  await expect(bar).toHaveCSS("position", "static")
  await add.focus()
  await add.evaluate(el => window.scrollBy({ top: el.getBoundingClientRect().top - 32, behavior: "instant" }))
  await expect(add).toBeFocused()
  await expect(add).toBeInViewport({ ratio: 1 })
  await page.setViewportSize({ width: 375, height: 812 })
  await expect(header).toHaveCSS("position", "sticky")
  await expect(bar).toHaveCSS("position", "sticky")
  await expect.poll(async () => (await bar.boundingBox()).y >= await header.evaluate(el => el.getBoundingClientRect().bottom)).toBe(true)
  await expect.poll(async () => (await add.boundingBox()).y >= await bar.evaluate(el => el.getBoundingClientRect().bottom)).toBe(true)
  await expect(add).toBeFocused()
  await expect(add).toBeInViewport({ ratio: 1 })
  // Simulate taller controls after text reflow while the same dish retains focus.
  await bar.evaluate(el => { el.style.paddingBottom = "64px" })
  await expect.poll(async () => (await add.boundingBox()).y >= await bar.evaluate(el => el.getBoundingClientRect().bottom)).toBe(true)
  await expect(add).toBeFocused()
  await expect(add).toBeInViewport({ ratio: 1 })
  isolated.assertIsolated()
})

test("Batch D refuses a lossy publication acknowledgement and retains newer edits", async ({ isolated }) => {
  const { page, publish } = await settingsFixture(isolated)
  await page.goto("/staff/restaurant")
  const phone = page.locator("#profile-phone")
  await phone.fill("20 123 456")
  const received = Promise.withResolvers()
  const release = Promise.withResolvers()
  await page.route("**/api/admin/catalog", async r => {
    if (r.request().method() !== "PUT") return r.fallback()
    const body = r.request().postDataJSON()
    received.resolve(body.settings.phone)
    await release.promise
    delete body.settings.phone
    await r.fulfill({ json: { ...body, revision: body.revision + 1 } })
  })
  await publish.click()
  assert.equal(await received.promise, "20 123 456")
  await phone.fill("71 222 333")
  release.resolve()
  await expect(page.locator("main").getByRole("alert").first()).toBeVisible()
  await expect(phone).toHaveValue("71 222 333")
  await expect(publish).not.toHaveText("Saved")
  isolated.assertIsolated()
})

test("Batch D reopened owner menu still checks dishes and photos after contact removal", async ({ isolated }) => {
  const initial = await discovery(isolated, "en", 375, 812, "maximum")
  await verifyOwnerMenu(initial.page, true)
  const reopened = await discovery(isolated)
  await expect(reopened.page.locator('footer a[href^="tel:"]')).toHaveCount(0)
  await reopened.page.route("**/api/catalog", route => route.fulfill({ json: discoveryCatalog("normal") }))
  await verifyOwnerMenu(reopened.page)
  isolated.assertIsolated()
})

for (const mode of ["single", "sold-out", "no-photos", "empty-menu"]) {
  test("Batch D owner reopens published menu · " + mode, async ({ isolated }) => {
    const { page, items } = await discovery(isolated, "en", 375, 812, mode, "/browser-test/discovery")
    const catalog = discoveryCatalog(mode)
    await page.route("**/api/catalog", route => route.fulfill({ json: catalog }))
    await expect(items).toHaveCount(catalog.items.length)
    if (mode === "single") {
      await expect(items.locator(".money")).toHaveText("12 TND")
      await expect(items.locator("button").first()).toBeEnabled()
      await items.locator("img").evaluate(img => {
        const decode = img.decode.bind(img)
        img.decode = async () => {
          await decode()
          img.dataset.verified = "yes"
        }
      })
    }
    await verifyOwnerMenu(page)
    if (mode === "single") await expect(items.locator("img")).toHaveAttribute("data-verified", "yes")
    if (mode === "sold-out") {
      await expect(items.locator("button:enabled")).toHaveCount(0)
      await expect(items.locator("img").first()).toBeVisible()
    }
    if (mode === "no-photos") {
      await expect(items.locator("button:enabled").first()).toBeVisible()
      await expect(items.locator("img")).toHaveCount(0)
    }
    isolated.assertIsolated()
  })
}
