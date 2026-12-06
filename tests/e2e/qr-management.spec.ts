import { createHash, randomUUID } from "node:crypto";
import { Pool } from "pg";
import { test, expect } from "./fixtures";

const baseURL = process.env.CLICKMENU_QR_MANAGEMENT_BASE_URL;
const password = process.env.CLICKMENU_QR_MANAGEMENT_PASSWORD;
const databaseURL = process.env.CLICKMENU_QR_MANAGEMENT_DATABASE_URL;
const sentinelId = process.env.CLICKMENU_QR_MANAGEMENT_SENTINEL_ID;
if (!baseURL || !password || !databaseURL || !sentinelId) {
  throw new Error("QR management tests require the isolated app runner environment.");
}

const testPassword: string = password;
const testSentinelId: string = sentinelId;
const pool = new Pool({ connectionString: databaseURL, ssl: false, max: 1, connectionTimeoutMillis: 3_000 });

test.afterAll(async () => {
  await pool.end();
});

async function apiRequest(
  page: import("@playwright/test").Page,
  pathname: string,
  method = "GET",
  payload?: unknown,
) {
  return page.evaluate(async ({ path, verb, body }) => {
    const response = await fetch(path, {
      method: verb,
      ...(body === undefined ? {} : {
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
    });
    return { status: response.status, body: await response.json().catch(() => null) as Record<string, unknown> | null };
  }, { path: pathname, verb: method, body: payload });
}

function expectDiagnostic(diagnostics: { expectedHttpResponses: Array<{ path: string; status: number; count: number }> }, path: string, status: number, count = 1) {
  diagnostics.expectedHttpResponses.push({ path, status, count });
}

function tokenFromUrl(value: string) {
  const url = new URL(value);
  const match = /^\/t\/([A-Za-z0-9_-]{43})$/u.exec(url.pathname);
  expect(url.origin).toBe(baseURL);
  expect(match, "QR destination must contain one canonical table token").not.toBeNull();
  return match?.[1] as string;
}

async function openToken(page: import("@playwright/test").Page, token: string, valid: boolean) {
  const response = await page.goto(`/t/${token}`).catch(() => null);
  expect(response?.status(), "table destination navigation should complete").toBe(200);
  // Keep raw credentials out of Playwright's failure context while retaining the resolved page state.
  await page.evaluate(() => window.history.replaceState(window.history.state, "", "/menu"));
  if (valid) {
    await expect(page.getByText("You’re at table", { exact: false })).toContainText("E2E QR Lifecycle Table");
  } else {
    await expect(page.getByRole("heading", { name: "This table QR link is unavailable" })).toBeVisible();
  }
}

async function tableCard(page: import("@playwright/test").Page) {
  return page.getByRole("article").filter({ has: page.getByRole("heading", { name: "E2E QR Lifecycle Table", exact: true }) });
}

test("QR creation, validation, activation, rotation, recovery, deactivation, and soft deletion", async ({ page, diagnostics }) => {
  await page.goto(`${baseURL}/menu`);
  // These protected reads and mutations are expected to reject an anonymous visitor.
  expectDiagnostic(diagnostics, "/api/admin/tables", 401);
  expectDiagnostic(diagnostics, "/api/admin/tables", 401);
  expectDiagnostic(diagnostics, `/api/admin/tables/${testSentinelId}`, 401, 2);
  expectDiagnostic(diagnostics, `/api/admin/tables/${testSentinelId}/rotate`, 401);
  expectDiagnostic(diagnostics, `/api/admin/tables/${testSentinelId}/recover`, 401);
  expect((await apiRequest(page, "/api/admin/tables")).status).toBe(401);
  expect((await apiRequest(page, "/api/admin/tables", "POST", { label: "Unauthorized QR" })).status).toBe(401);
  expect((await apiRequest(page, `/api/admin/tables/${testSentinelId}`, "PATCH", { isActive: false })).status).toBe(401);
  expect((await apiRequest(page, `/api/admin/tables/${testSentinelId}`, "DELETE")).status).toBe(401);
  expect((await apiRequest(page, `/api/admin/tables/${testSentinelId}/rotate`, "POST", { rotationId: randomUUID(), expectedVersion: 1 })).status).toBe(401);
  expect((await apiRequest(page, `/api/admin/tables/${testSentinelId}/recover`)).status).toBe(401);

  await page.goto(`${baseURL}/admin/login`);
  await page.getByLabel("Password").fill(testPassword);
  const loginResponse = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/auth/login" && response.request().method() === "POST");
  await page.getByRole("button", { name: "Sign in" }).click();
  expect((await loginResponse).status()).toBe(200);
  await expect(page).toHaveURL(`${baseURL}/admin/menu`);

  await page.goto(`${baseURL}/admin/tables`);
  await expect(page.getByRole("heading", { name: "A menu on every table." })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Create a QR code" })).toBeVisible();
  const listedTables = await apiRequest(page, "/api/admin/tables");
  expect(listedTables.status).toBe(200);
  const tableSummaries = listedTables.body?.tables;
  expect(Array.isArray(tableSummaries)).toBe(true);
  for (const table of tableSummaries as Array<Record<string, unknown>>) {
    expect(table).not.toHaveProperty("qrToken");
    expect(table).not.toHaveProperty("qrTokenHash");
  }

  // Reject malformed, duplicate, and unauthorized lifecycle requests before creating the target row.
  expectDiagnostic(diagnostics, "/api/admin/tables", 400);
  expectDiagnostic(diagnostics, "/api/admin/tables", 409);
  expectDiagnostic(diagnostics, "/api/admin/tables/not-a-uuid", 404);
  expectDiagnostic(diagnostics, `/api/admin/tables/${testSentinelId}/rotate`, 400);
  expectDiagnostic(diagnostics, `/api/admin/tables/${testSentinelId}/recover`, 404);
  expect((await apiRequest(page, "/api/admin/tables", "POST", { label: "   " })).status).toBe(400);
  expect((await apiRequest(page, "/api/admin/tables", "POST", { label: "E2E QR sentinel table" })).status).toBe(409);
  expect((await apiRequest(page, "/api/admin/tables/not-a-uuid", "PATCH", { isActive: false })).status).toBe(404);
  expect((await apiRequest(page, `/api/admin/tables/${testSentinelId}/rotate`, "POST", { rotationId: "invalid", expectedVersion: 1 })).status).toBe(400);
  expect((await apiRequest(page, `/api/admin/tables/${testSentinelId}/recover`)).status).toBe(404);

  await page.getByLabel("Table label").fill("E2E QR Lifecycle Table");
  const createResponsePromise = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/admin/tables" && response.request().method() === "POST");
  await page.getByRole("button", { name: "Add table" }).click();
  const createResponse = await createResponsePromise;
  expect(createResponse.status()).toBe(201);
  const created = await createResponse.json() as { table: { id: string; qrStatus: string; qrVersion: number }; url: string };
  expect(created.table).toMatchObject({ qrStatus: "active", qrVersion: 1 });
  expect(created.table).not.toHaveProperty("qrToken");
  expect(created.table).not.toHaveProperty("qrTokenHash");
  const originalToken = tokenFromUrl(created.url);
  const originalHash = createHash("sha256").update(Buffer.from(originalToken, "base64url")).digest("hex");
  let stored = await pool.query("SELECT label, qr_token_hash, qr_version, qr_status FROM restaurant_tables WHERE id = $1", [created.table.id]);
  expect(stored.rows[0]).toMatchObject({ label: "E2E QR Lifecycle Table", qr_token_hash: originalHash, qr_version: 1, qr_status: "active" });
  await openToken(page, originalToken, true);

  // A valid token is enough to establish the table context. Do not submit an order in this QR lifecycle suite.
  await page.goto(`${baseURL}/admin/tables`);
  await page.getByRole("tab", { name: "Saved tables" }).click();
  let card = await tableCard(page);
  await expect(card.getByText("Active", { exact: true })).toBeVisible();
  await expect(card.getByRole("button", { name: "Delete QR" })).toHaveCount(0);

  expectDiagnostic(diagnostics, `/api/admin/tables/${created.table.id}`, 409);
  expect((await apiRequest(page, `/api/admin/tables/${created.table.id}`, "DELETE")).status).toBe(409);
  stored = await pool.query("SELECT qr_token_hash, qr_version, qr_status FROM restaurant_tables WHERE id = $1", [created.table.id]);
  expect(stored.rows[0]).toMatchObject({ qr_token_hash: originalHash, qr_version: 1, qr_status: "active" });

  // Deactivation preserves that QR record but stops the old credential from resolving.
  const deactivateResponse = page.waitForResponse((response) => new URL(response.url()).pathname === `/api/admin/tables/${created.table.id}` && response.request().method() === "PATCH");
  await card.getByRole("button", { name: "Deactivate" }).click();
  expect((await deactivateResponse).status()).toBe(200);
  await expect(card.getByText("Inactive", { exact: true })).toBeVisible();
  await openToken(page, originalToken, false);

  // Activation intentionally rotates to a fresh token; it must not revive the old print.
  await page.goto(`${baseURL}/admin/tables`);
  await page.getByRole("tab", { name: "Saved tables" }).click();
  card = await tableCard(page);
  page.once("dialog", (dialog) => void dialog.accept());
  const activationRotation = page.waitForResponse((response) => new URL(response.url()).pathname === `/api/admin/tables/${created.table.id}/rotate` && response.request().method() === "POST");
  await card.getByRole("button", { name: "Activate" }).click();
  const activationResponse = await activationRotation;
  expect(activationResponse.status()).toBe(200);
  const activated = await activationResponse.json() as { url: string; qrVersion: number; recovered: boolean };
  expect(activated).toMatchObject({ qrVersion: 2, recovered: false });
  const activatedToken = tokenFromUrl(activated.url);
  expect(activatedToken !== originalToken).toBe(true);
  await openToken(page, originalToken, false);
  await openToken(page, activatedToken, true);

  // Explicit rotation replaces the current destination, while current-token recovery returns that replacement.
  await page.goto(`${baseURL}/admin/tables`);
  await page.getByRole("tab", { name: "Saved tables" }).click();
  card = await tableCard(page);
  page.once("dialog", (dialog) => void dialog.accept());
  const rotationResponsePromise = page.waitForResponse((response) => new URL(response.url()).pathname === `/api/admin/tables/${created.table.id}/rotate` && response.request().method() === "POST");
  await card.getByRole("button", { name: "Rotate QR code" }).click();
  const rotationResponse = await rotationResponsePromise;
  expect(rotationResponse.status()).toBe(200);
  const rotated = await rotationResponse.json() as { url: string; qrVersion: number; recovered: boolean };
  expect(rotated).toMatchObject({ qrVersion: 3, recovered: false });
  const rotatedToken = tokenFromUrl(rotated.url);
  expect(rotatedToken !== activatedToken).toBe(true);
  await openToken(page, activatedToken, false);
  await openToken(page, rotatedToken, true);

  stored = await pool.query("SELECT qr_token_hash, qr_version, qr_status, rotation_request_hash, rotation_token_ciphertext FROM restaurant_tables WHERE id = $1", [created.table.id]);
  expect(stored.rows[0]).toMatchObject({ qr_token_hash: createHash("sha256").update(Buffer.from(rotatedToken, "base64url")).digest("hex"), qr_version: 3, qr_status: "active" });
  expect(stored.rows[0].rotation_request_hash).toMatch(/^[a-f0-9]{64}$/u);
  const recoveryCiphertext = (stored.rows[0].rotation_token_ciphertext as string).split(".");
  expect(recoveryCiphertext).toHaveLength(4);
  expect(recoveryCiphertext[0]).toBe("v1");
  expect(recoveryCiphertext[1]).toMatch(/^[A-Za-z0-9_-]{16}$/u);
  expect(recoveryCiphertext[2]).toMatch(/^[A-Za-z0-9_-]{22}$/u);
  expect(recoveryCiphertext[3]).toMatch(/^[A-Za-z0-9_-]{58}$/u);

  await page.goto(`${baseURL}/admin/tables`);
  await page.getByRole("tab", { name: "Saved tables" }).click();
  card = await tableCard(page);
  const recoveryResponsePromise = page.waitForResponse((response) => new URL(response.url()).pathname === `/api/admin/tables/${created.table.id}/recover` && response.request().method() === "GET");
  await card.getByRole("button", { name: "Recover current QR" }).click();
  const recoveryResponse = await recoveryResponsePromise;
  expect(recoveryResponse.status()).toBe(200);
  const recovered = await recoveryResponse.json() as { url: string; qrVersion: number; recovered: boolean };
  expect(recovered).toMatchObject({ qrVersion: 3, recovered: true });
  expect(tokenFromUrl(recovered.url) === rotatedToken).toBe(true);
  const recoveredUiUrl = await page.locator("#table-qr-url").inputValue();
  expect(tokenFromUrl(recoveredUiUrl) === rotatedToken).toBe(true);
  await openToken(page, originalToken, false);
  await openToken(page, activatedToken, false);
  await openToken(page, rotatedToken, true);

  // Delete is offered only after deactivation. The application retains a deleted table row for order history.
  await page.goto(`${baseURL}/admin/tables`);
  await page.getByRole("tab", { name: "Saved tables" }).click();
  card = await tableCard(page);
  await card.getByRole("button", { name: "Deactivate" }).click();
  await expect(card.getByText("Inactive", { exact: true })).toBeVisible();
  await openToken(page, rotatedToken, false);
  await page.goto(`${baseURL}/admin/tables`);
  await page.getByRole("tab", { name: "Saved tables" }).click();
  card = await tableCard(page);
  await expect(card.getByRole("button", { name: "Delete QR" })).toBeVisible();
  page.once("dialog", (dialog) => void dialog.accept());
  const deleteResponsePromise = page.waitForResponse((response) => new URL(response.url()).pathname === `/api/admin/tables/${created.table.id}` && response.request().method() === "DELETE");
  await card.getByRole("button", { name: "Delete QR" }).click();
  expect((await deleteResponsePromise).status()).toBe(200);
  await expect(card.getByText("QR deleted", { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole("tab", { name: "Saved tables" }).click();
  card = await tableCard(page);
  await expect(card.getByText("QR deleted", { exact: true })).toBeVisible();
  await expect(card.getByRole("button", { name: "Generate new QR" })).toBeVisible();
  await openToken(page, rotatedToken, false);

  stored = await pool.query("SELECT label, qr_token_hash, qr_version, qr_status, rotation_request_hash, rotation_token_ciphertext FROM restaurant_tables WHERE id = $1", [created.table.id]);
  expect(stored.rows[0]).toEqual({
    label: "E2E QR Lifecycle Table",
    qr_token_hash: null,
    qr_version: 4,
    qr_status: "deleted",
    rotation_request_hash: null,
    rotation_token_ciphertext: null,
  });
  expectDiagnostic(diagnostics, `/api/admin/tables/${created.table.id}`, 404);
  expect((await apiRequest(page, `/api/admin/tables/${created.table.id}`, "PATCH", { isActive: true })).status).toBe(404);
  expect((await pool.query("SELECT count(*)::int AS count FROM dine_in_orders WHERE table_id = $1", [created.table.id])).rows[0].count).toBe(0);
  const sentinel = await pool.query("SELECT label, qr_token_hash, qr_version, qr_status FROM restaurant_tables WHERE id = $1", [testSentinelId]);
  expect(sentinel.rows[0]).toMatchObject({ label: "E2E QR sentinel table", qr_version: 1, qr_status: "active" });
});
