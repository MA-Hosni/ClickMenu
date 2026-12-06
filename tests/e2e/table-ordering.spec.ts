import { randomBytes } from "node:crypto";
import { test, expect } from "./fixtures";
import { navigateTo } from "./helpers";

const activeToken = process.env.CLICKMENU_ACTIVE_TABLE_TOKEN;
const inactiveToken = process.env.CLICKMENU_INACTIVE_TABLE_TOKEN;
if (!activeToken || !inactiveToken) {
  throw new Error("Table-ordering tests must run through the isolated app runner.");
}

function orderPayload(tableToken: string, overrides: Record<string, unknown> = {}) {
  return {
    tableToken,
    customerName: "E2E API Order Guest",
    items: [{ productId: "test-dish", quantity: 1, optionIds: ["oat-milk"] }],
    ...overrides,
  };
}

async function postOrder(page: import("@playwright/test").Page, token: string, overrides: Record<string, unknown> = {}) {
  const key = randomBytes(32).toString("base64url");
  return page.evaluate(async ({ request, idempotencyKey }) => {
    const response = await fetch("/api/dine-in/orders", {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": idempotencyKey },
      body: JSON.stringify(request),
    });
    return { status: response.status, body: await response.json() };
  }, { request: orderPayload(token, overrides), idempotencyKey: key });
}

test("only an active table token opens ordering and server rejects invalid table contexts", async ({ page, diagnostics }) => {
  await navigateTo(page, `/t/${activeToken}`);
  await expect(page.getByText("E2E active table", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Make it yours: Test dish" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add Second test dish" })).toBeVisible();
  await page.getByRole("button", { name: "Add Second test dish" }).click();
  await expect(page.getByRole("button", { name: "Your order (1)" })).toBeVisible();

  diagnostics.expectedHttpResponses.push(
    { path: "/api/dine-in/orders", status: 400, count: 1 },
    { path: "/api/dine-in/orders", status: 404, count: 2 },
  );
  for (const [token, status] of [["malformed-token", 400], [randomBytes(32).toString("base64url"), 404], [inactiveToken, 404]] as const) {
    const rejected = await postOrder(page, token);
    expect(rejected.status).toBe(status);
  }

  await navigateTo(page, "/t/malformed-token");
  await expect(page.locator("main[role='alert']")).toContainText("This table QR link is unavailable");
});

test("public home and menu remain read-only while intake is enabled", async ({ page, diagnostics }) => {
  diagnostics.expectedHttpResponses.push({ path: "/api/dine-in/orders", status: 400, count: 1 });
  for (const route of ["/", "/menu"]) {
    await navigateTo(page, route);
    await expect(page.getByRole("button", { name: /Your order/u })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Add Test dish/u })).toHaveCount(0);
    await page.getByRole("button", { name: "Make it yours: Test dish" }).click();
    const details = page.getByRole("dialog");
    await expect(details.getByLabel(/Oat milk/u)).toHaveCount(0);
    await expect(details.getByRole("button", { name: "Increase quantity" })).toHaveCount(0);
    await details.getByRole("button", { name: "Close" }).click();
  }

  const publicSubmission = await postOrder(page, "");
  expect(publicSubmission.status).toBe(400);
});

test("cart supports options, quantity changes, multiple dishes, removal, and current totals", async ({ page }) => {
  await navigateTo(page, `/t/${activeToken}`);
  await page.getByRole("button", { name: "Make it yours: Test dish" }).click();
  const details = page.getByRole("dialog");
  await details.getByLabel(/Oat milk/u).check();
  await details.getByRole("button", { name: "Increase quantity" }).click();
  await expect(details.getByRole("button", { name: /Add to order/u })).toContainText("15.200");
  await details.getByRole("button", { name: /Add to order/u }).click();

  await page.getByRole("button", { name: "Add Second test dish" }).click();
  await page.getByRole("button", { name: /Your order \(3\)/u }).click();
  const cart = page.getByRole("dialog");
  await expect(cart).toContainText("Oat milk");
  await expect(cart).toContainText("19.400 TND");
  await cart.getByRole("article").filter({ hasText: /^Test dish/u }).getByRole("button", { name: "Decrease quantity" }).click();
  await expect(cart).toContainText("11.800 TND");
  await cart.getByRole("article").filter({ hasText: /^Second test dish/u }).getByRole("button", { name: "Remove" }).click();
  await expect(cart).toContainText("7.600 TND");
  await cart.getByRole("article").filter({ hasText: /^Test dish/u }).getByRole("button", { name: "Remove" }).click();
  await expect(cart).toContainText("Your table is waiting.");
  await expect(cart.getByRole("button", { name: "Place dine-in order" })).toHaveCount(0);
});

test("sold-out dishes and invalid options cannot be submitted", async ({ page, diagnostics }) => {
  await navigateTo(page, `/t/${activeToken}`);
  const soldOutCard = page.getByRole("article").filter({ has: page.getByRole("heading", { name: "Sold out tart", exact: true }) });
  await expect(soldOutCard.getByRole("button", { name: "Add Sold out tart" })).toBeDisabled();
  await expect(soldOutCard).toContainText("Sold out today");

  diagnostics.expectedHttpResponses.push({ path: "/api/dine-in/orders", status: 400, count: 3 });
  const unavailable = await postOrder(page, activeToken, {
    items: [{ productId: "sold-out-dish", quantity: 1, optionIds: [] }],
  });
  expect(unavailable.status).toBe(400);
  const invalidOption = await postOrder(page, activeToken, {
    items: [{ productId: "test-dish", quantity: 1, optionIds: ["option-from-another-dish"] }],
  });
  expect(invalidOption.status).toBe(400);
  const emptyCart = await postOrder(page, activeToken, { items: [] });
  expect(emptyCart.status).toBe(400);
});

test("valid checkout persists the customer order and displays its receipt", async ({ page }) => {
  await navigateTo(page, `/t/${activeToken}`);
  await page.getByRole("button", { name: "Make it yours: Test dish" }).click();
  const details = page.getByRole("dialog");
  await details.getByLabel(/Oat milk/u).check();
  await details.getByRole("button", { name: "Increase quantity" }).click();
  await details.getByRole("button", { name: /Add to order/u }).click();
  await page.getByRole("button", { name: "Add Second test dish" }).click();
  await page.getByRole("button", { name: /Your order \(3\)/u }).click();

  const cart = page.getByRole("dialog");
  await expect(cart).toContainText("19.400 TND");
  await cart.getByLabel(/^Your name/u).fill("E2E Checkout Guest");
  await cart.getByRole("button", { name: "Place dine-in order" }).click();
  const receiptHeading = page.getByRole("heading", { name: "Order received", exact: true });
  await expect(receiptHeading).toBeVisible();
  const receipt = receiptHeading.locator("..");
  await expect(receipt.locator("code")).toHaveText(/^[0-9a-f-]{36}$/u);
});

test("same idempotency key replays one order and database failures show no success receipt", async ({ page, diagnostics }) => {
  await navigateTo(page, `/t/${activeToken}`);
  const key = randomBytes(32).toString("base64url");
  const duplicateRequest = orderPayload(activeToken, { customerName: "E2E Duplicate Guest" });
  const submit = () => page.evaluate(async ({ request, idempotencyKey }) => {
    const response = await fetch("/api/dine-in/orders", {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": idempotencyKey },
      body: JSON.stringify(request),
    });
    return { status: response.status, body: await response.json() };
  }, { request: duplicateRequest, idempotencyKey: key });
  const first = await submit();
  const replay = await submit();
  expect(first.status).toBe(201);
  expect(replay.status).toBe(200);
  expect(replay.body.orderId).toBe(first.body.orderId);
  expect(replay.body.trackingToken).toBe(first.body.trackingToken);

  await page.getByRole("button", { name: "Make it yours: Test dish" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /Add to order/u }).click();
  await page.getByRole("button", { name: /Your order \(1\)/u }).click();
  const cart = page.getByRole("dialog");
  await cart.getByLabel(/^Your name/u).fill("E2E trigger server failure");
  diagnostics.expectedHttpResponses.push({ path: "/api/dine-in/orders", status: 500, count: 1 });
  const failedResponse = page.waitForResponse((response) => response.url().includes("/api/dine-in/orders") && response.status() === 500);
  await cart.getByRole("button", { name: "Place dine-in order" }).click();
  await failedResponse;
  await expect(cart.getByRole("alert")).toContainText("We could not confirm the order");
  await expect(cart.getByRole("heading", { name: "Order received" })).toHaveCount(0);
});
