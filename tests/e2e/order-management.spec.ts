import { Pool } from "pg";
import { test, expect } from "./fixtures";

const baseURL = process.env.CLICKMENU_ORDER_MANAGEMENT_BASE_URL;
const password = process.env.CLICKMENU_ORDER_MANAGEMENT_PASSWORD;
const databaseURL = process.env.CLICKMENU_ORDER_MANAGEMENT_DATABASE_URL;
const rawFixtures = process.env.CLICKMENU_ORDER_MANAGEMENT_FIXTURES;
if (!baseURL || !password || !databaseURL || !rawFixtures) {
  throw new Error("Order management tests require the isolated app runner environment.");
}

type OrderFixture = { id: string; trackingToken: string; tableId: string; tableLabel: string; customerName: string };
type FixtureSet = { tables: Array<{ id: string; label: string }>; orders: Record<"lifecycle" | "rejected" | "cancelled" | "confirm-prepare" | "unrelated", OrderFixture>; legacyOrderId: string };
const testPassword: string = password;
const fixtures = JSON.parse(rawFixtures) as FixtureSet;
const pool = new Pool({ connectionString: databaseURL, ssl: false, max: 1, connectionTimeoutMillis: 3_000 });

test.afterAll(async () => { await pool.end(); });

async function apiRequest(page: import("@playwright/test").Page, pathname: string, method = "GET", payload?: unknown) {
  return page.evaluate(async ({ path, verb, body }) => {
    const response = await fetch(path, {
      method: verb,
      ...(body === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
    });
    return { status: response.status, body: await response.json().catch(() => null) as Record<string, unknown> | null };
  }, { path: pathname, verb: method, body: payload });
}

function expectHttp(
  diagnostics: { expectedHttpResponses: Array<{ path: string; status: number; count: number }> },
  path: string,
  status: number,
  count = 1,
) {
  diagnostics.expectedHttpResponses.push({ path, status, count });
}

function ticket(page: import("@playwright/test").Page, order: OrderFixture) {
  return page.getByRole("listitem").filter({ has: page.getByRole("button", { name: `View order for ${order.tableLabel}, ${order.customerName}` }) });
}

async function waitForStatusUpdate(page: import("@playwright/test").Page, orderId: string) {
  const response = await page.waitForResponse((candidate) =>
    new URL(candidate.url()).pathname === `/api/admin/dine-in/orders/${orderId}` && candidate.request().method() === "PATCH",
  );
  expect(response.status()).toBe(200);
  return response.json() as Promise<{ status: string; revision?: number }>;
}

async function openOrder(page: import("@playwright/test").Page, order: OrderFixture) {
  await page.getByRole("button", { name: `View order for ${order.tableLabel}, ${order.customerName}` }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("dialog")).toContainText(order.customerName);
}

async function storedStatus(orderId: string) {
  const result = await pool.query("SELECT status, table_id, updated_at FROM dine_in_orders WHERE id = $1", [orderId]);
  expect(result.rowCount).toBe(1);
  return result.rows[0] as { status: string; table_id: string; updated_at: number };
}

async function login(page: import("@playwright/test").Page) {
  await page.goto(`${baseURL}/admin/login`);
  await page.getByLabel("Password").fill(testPassword);
  const responsePromise = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/auth/login" && response.request().method() === "POST");
  await page.getByRole("button", { name: "Sign in" }).click();
  expect((await responsePromise).status()).toBe(200);
}

test("dine-in board, historical records, status lifecycle, and customer tracking remain consistent", async ({ page, diagnostics }) => {
  const listPath = "/api/admin/dine-in/orders?limit=25&status=in_progress";
  const listPathname = "/api/admin/dine-in/orders";
  const unauthOrderPath = `/api/admin/dine-in/orders/${fixtures.orders.lifecycle.id}`;
  expectHttp(diagnostics, listPathname, 401);
  expectHttp(diagnostics, unauthOrderPath, 401);
  expectHttp(diagnostics, `/api/dine-in/orders/${fixtures.orders.unrelated.id}/tracking`, 404);
  expectHttp(diagnostics, unauthOrderPath, 409, 2);

  await page.goto(`${baseURL}/menu`);
  expect((await apiRequest(page, listPath)).status).toBe(401);
  expect((await apiRequest(page, unauthOrderPath, "PATCH", { status: "confirmed" })).status).toBe(401);
  await page.goto(`${baseURL}/admin/orders`);
  await expect(page).toHaveURL(`${baseURL}/admin/login`);

  await login(page);
  await page.goto(`${baseURL}/admin/orders`);
  const board = page.getByRole("region", { name: "Registered-table orders" });
  await expect(board).toBeVisible();
  await expect(board.getByLabel("Order summary")).toBeVisible();
  await expect(board.getByText("5", { exact: true })).toBeVisible();
  await expect(board.getByRole("button", { name: `View order for ${fixtures.orders.lifecycle.tableLabel}, ${fixtures.orders.lifecycle.customerName}` })).toBeVisible();

  // A finished filter with no finished rows shows the board's empty state without a selected detail.
  await board.getByRole("button", { name: "Finished" }).click();
  await expect(board.getByText("No dine-in orders match this view.")).toBeVisible();
  await expect(board.getByLabel("Order summary")).toBeVisible();
  await board.getByRole("button", { name: "In progress" }).click();
  await expect(board.getByRole("button", { name: `View order for ${fixtures.orders.lifecycle.tableLabel}, ${fixtures.orders.lifecycle.customerName}` })).toBeVisible();

  // Verify the complete saved snapshot and close the drawer without losing the board.
  const trackingURL = `${baseURL}/track/${fixtures.orders.lifecycle.id}#${fixtures.orders.lifecycle.trackingToken}`;
  await page.goto(trackingURL);
  await expect(page.getByRole("heading", { name: "Track your order" })).toBeVisible();
  await expect(page.getByText("Waiting for restaurant confirmation")).toBeVisible();
  await page.goto(`${baseURL}/admin/orders`);
  await openOrder(page, fixtures.orders.lifecycle);
  const detail = page.getByRole("dialog");
  await expect(detail).toContainText("Window Table");
  await expect(detail).toContainText("E2E Test Dish");
  await expect(detail).toContainText("E2E Test Extra");
  await expect(detail).toContainText("2 ×");
  await expect(detail).toContainText("7.400 TND");
  await expect(detail).toContainText("14.800 TND");
  await expect(detail).toContainText("E2E order note");
  await expect(detail.locator("time")).toBeVisible();
  await detail.getByRole("button", { name: "Close order details" }).click();
  await expect(detail).toBeHidden();
  await expect(board).toBeVisible();
  await expect(board.getByRole("button", { name: `View order for ${fixtures.orders.lifecycle.tableLabel}, ${fixtures.orders.lifecycle.customerName}` })).toBeVisible();

  // The ordinary detail actions exercise pending -> confirmed -> preparing -> completed.
  await openOrder(page, fixtures.orders.lifecycle);
  let update = waitForStatusUpdate(page, fixtures.orders.lifecycle.id);
  await page.getByRole("dialog").getByRole("button", { name: "Confirm order" }).click();
  expect(await update).toMatchObject({ status: "confirmed" });
  expect((await storedStatus(fixtures.orders.lifecycle.id)).status).toBe("confirmed");

  update = waitForStatusUpdate(page, fixtures.orders.lifecycle.id);
  await page.getByRole("dialog").getByRole("button", { name: "Start preparing" }).click();
  expect(await update).toMatchObject({ status: "preparing" });
  const preparing = await storedStatus(fixtures.orders.lifecycle.id);
  expect(preparing).toMatchObject({ status: "preparing", table_id: fixtures.orders.lifecycle.tableId });

  expect((await apiRequest(page, unauthOrderPath, "PATCH", { status: "cancelled" })).status).toBe(409);
  update = waitForStatusUpdate(page, fixtures.orders.lifecycle.id);
  await page.getByRole("dialog").getByRole("button", { name: "Mark as done" }).click();
  expect(await update).toMatchObject({ status: "completed" });
  const completed = await storedStatus(fixtures.orders.lifecycle.id);
  expect(completed).toMatchObject({ status: "completed", table_id: fixtures.orders.lifecycle.tableId });

  // Reject and cancel are explicit destructive confirmations and reach terminal states.
  await page.getByRole("dialog").getByRole("button", { name: "Close order details" }).click();
  await expect(board).toBeVisible();
  await openOrder(page, fixtures.orders.rejected);
  await page.getByRole("dialog").getByRole("button", { name: "Reject order" }).click();
  await expect(page.getByRole("group", { name: "Reject this order? It cannot be reopened." })).toBeVisible();
  update = waitForStatusUpdate(page, fixtures.orders.rejected.id);
  await page.getByRole("dialog").getByRole("button", { name: "Yes, reject" }).click();
  expect(await update).toMatchObject({ status: "rejected" });
  expect((await storedStatus(fixtures.orders.rejected.id)).status).toBe("rejected");
  await page.getByRole("dialog").getByRole("button", { name: "Close order details" }).click();

  await openOrder(page, fixtures.orders.cancelled);
  await page.getByRole("dialog").getByRole("button", { name: "Cancel order" }).click();
  await expect(page.getByRole("group", { name: "Cancel this order? This stops further preparation." })).toBeVisible();
  update = waitForStatusUpdate(page, fixtures.orders.cancelled.id);
  await page.getByRole("dialog").getByRole("button", { name: "Yes, cancel order" }).click();
  expect(await update).toMatchObject({ status: "cancelled" });
  expect((await storedStatus(fixtures.orders.cancelled.id)).status).toBe("cancelled");
  await page.getByRole("dialog").getByRole("button", { name: "Close order details" }).click();

  // The card's atomic confirm-and-prepare action is distinct from the detail-step flow.
  const combinedTicket = await ticket(page, fixtures.orders["confirm-prepare"]);
  const combinedResponsePromise = page.waitForResponse((response) => new URL(response.url()).pathname === `/api/admin/dine-in/orders/${fixtures.orders["confirm-prepare"].id}` && response.request().method() === "PATCH");
  await combinedTicket.getByRole("button", { name: "Confirm & prepare" }).click();
  const combinedResponse = await combinedResponsePromise;
  expect(combinedResponse.status()).toBe(200);
  expect(await combinedResponse.json()).toMatchObject({ status: "preparing" });
  expect((await storedStatus(fixtures.orders["confirm-prepare"].id)).status).toBe("preparing");
  await expect(combinedTicket.getByText("Preparing", { exact: true })).toBeVisible();
  expect((await storedStatus(fixtures.orders["confirm-prepare"].id)).status).toBe("preparing");

  // Repeated terminal updates are rejected and cannot duplicate or alter any other record.
  expect((await apiRequest(page, `/api/admin/dine-in/orders/${fixtures.orders.lifecycle.id}`, "PATCH", { status: "completed" })).status).toBe(409);
  const allOrders = await pool.query("SELECT id, status, table_id FROM dine_in_orders ORDER BY id");
  expect(allOrders.rowCount).toBe(5);
  const unrelated = allOrders.rows.find((row) => row.id === fixtures.orders.unrelated.id);
  expect(unrelated).toMatchObject({ status: "pending", table_id: fixtures.orders.unrelated.tableId });
  expect(allOrders.rows.find((row) => row.id === fixtures.orders["confirm-prepare"].id)?.status).toBe("preparing");

  // A bearer token belongs to exactly one order; reusing it for another order is unavailable.
  await page.goto(`${baseURL}/track/${fixtures.orders.unrelated.id}#${fixtures.orders.rejected.trackingToken}`);
  await expect(page.getByText("This tracking link is unavailable. Check the saved link and try again.")).toBeVisible();
  await page.goto(trackingURL);
  await expect(page.getByText("Order complete")).toBeVisible();

  // Historical normalized orders and preserved legacy records remain readable on their own tab.
  await page.goto(`${baseURL}/admin/orders`);
  await page.getByRole("tab", { name: "Historical orders" }).click();
  const history = page.getByRole("region", { name: "Past orders" });
  await expect(history).toBeVisible();
  await expect(history).toContainText("E2E Lifecycle Guest");
  await expect(history).toContainText("E2E Legacy Guest");
  await expect(history).toContainText("Legacy tea");
  const legacyRow = await pool.query("SELECT payload FROM orders WHERE id = $1", [fixtures.legacyOrderId]);
  expect(legacyRow.rowCount).toBe(1);
  expect(JSON.parse(legacyRow.rows[0].payload)).toMatchObject({ name: "E2E Legacy Guest", status: "new" });

  await page.reload();
  await page.getByRole("tab", { name: "Historical orders" }).click();
  await expect(history).toBeVisible();
  await expect(history).toContainText("E2E Legacy Guest");
  await expect(history).toContainText("E2E Lifecycle Guest");
});
