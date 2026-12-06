import { createServer, type Server } from "node:http";
import { Pool } from "pg";
import { test, expect } from "./fixtures";
import { createRestaurantSettingsFixture } from "../support/restaurant-settings-fixture.mjs";

const baseURL = process.env.CLICKMENU_RESTAURANT_SETTINGS_BASE_URL;
const password = process.env.CLICKMENU_RESTAURANT_SETTINGS_PASSWORD;
const databaseURL = process.env.CLICKMENU_RESTAURANT_SETTINGS_DATABASE_URL;
if (!baseURL || !password || !databaseURL) {
  throw new Error("Restaurant settings tests require the isolated app runner environment.");
}

const pool = new Pool({ connectionString: databaseURL, ssl: false, max: 1, connectionTimeoutMillis: 3_000 });
let attackerServer: Server | undefined;
let attackerOrigin: string;
const { expectedSettings } = createRestaurantSettingsFixture();
const settingField = (page: import("@playwright/test").Page, label: string) => label === "Address"
  ? page.getByRole("textbox", { name: label, exact: true })
  : page.getByLabel(label);

test.beforeAll(async () => {
  attackerServer = createServer((_request, response) => {
    response.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
    response.end("<!doctype html><html><body>Untrusted origin</body></html>");
  });
  await new Promise<void>((resolve, reject) => {
    attackerServer?.once("error", reject);
    attackerServer?.listen(0, "127.0.0.1", () => resolve());
  });
  const address = attackerServer.address();
  if (!address || typeof address === "string") throw new Error("Could not bind the local cross-origin test page.");
  attackerOrigin = `http://127.0.0.1:${address.port}`;
});

test.afterAll(async () => {
  await pool.end();
  if (attackerServer?.listening) await new Promise<void>((resolve, reject) => attackerServer?.close((error) => error ? reject(error) : resolve()));
});

async function login(page: import("@playwright/test").Page) {
  await page.goto(`${baseURL}/admin/login`);
  await page.getByLabel("Password").fill(password!);
  const response = page.waitForResponse((candidate) => new URL(candidate.url()).pathname === "/api/auth/login" && candidate.request().method() === "POST");
  await page.getByRole("button", { name: "Sign in" }).click();
  expect((await response).status()).toBe(200);
  await expect(page).toHaveURL(`${baseURL}/admin/menu`);
}

async function savedCatalog() {
  const result = await pool.query("SELECT revision, payload FROM restaurant_catalogs WHERE id = 1");
  expect(result.rowCount).toBe(1);
  return { revision: result.rows[0].revision as number, catalog: JSON.parse(result.rows[0].payload as string) as ReturnType<typeof createRestaurantSettingsFixture>["catalog"] };
}

async function apiRequest(page: import("@playwright/test").Page, method: "GET" | "PUT", payload?: unknown) {
  return page.evaluate(async ({ verb, body }) => {
    const response = await fetch("/api/admin/catalog", {
      method: verb,
      ...(body === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
    });
    return { status: response.status, body: await response.json() as Record<string, unknown> };
  }, { verb: method, body: payload });
}

test("supported settings save, persist after reload, and appear on public pages in English and Arabic", async ({ page }) => {
  await login(page);
  await page.goto(`${baseURL}/admin/restaurant`);
  const initialSettings = createRestaurantSettingsFixture().catalog.settings;
  for (const [label, value] of Object.entries({
    "Restaurant name": initialSettings.name,
    Tagline: initialSettings.tagline,
    "About the restaurant": initialSettings.description,
    Address: initialSettings.address,
    "Opening hours": initialSettings.hours,
    "Website address": initialSettings.publicUrl,
  })) await expect(settingField(page, label)).toHaveValue(value);

  for (const [label, value] of Object.entries({
    "Restaurant name": expectedSettings.name,
    Tagline: expectedSettings.tagline,
    "About the restaurant": expectedSettings.description,
    Address: expectedSettings.address,
    "Opening hours": expectedSettings.hours,
    "Website address": expectedSettings.publicUrl,
  })) await settingField(page, label).fill(value);

  const saveResponse = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/admin/catalog" && response.request().method() === "PUT");
  await page.getByRole("button", { name: "Save changes" }).click();
  expect((await saveResponse).status()).toBe(200);
  await expect(page.getByRole("status")).toContainText("Your menu is saved. Customers can see the latest version.");

  const stored = await savedCatalog();
  expect(stored.revision).toBe(2);
  expect(stored.catalog.settings).toEqual(expectedSettings);
  expect(stored.catalog.categories).toEqual(createRestaurantSettingsFixture().catalog.categories);
  expect(stored.catalog.items).toEqual(createRestaurantSettingsFixture().catalog.items);

  await page.reload();
  for (const [label, value] of Object.entries({
    "Restaurant name": expectedSettings.name,
    Tagline: expectedSettings.tagline,
    "About the restaurant": expectedSettings.description,
    Address: expectedSettings.address,
    "Opening hours": expectedSettings.hours,
    "Website address": expectedSettings.publicUrl,
  })) await expect(settingField(page, label)).toHaveValue(value);

  await page.goto(`${baseURL}/`);
  await expect(page.getByRole("link", { name: `${expectedSettings.name} home` })).toBeVisible();
  await expect(page.getByText(expectedSettings.tagline, { exact: true })).toBeVisible();
  await expect(page.getByText(expectedSettings.description, { exact: true })).toBeVisible();
  await expect(page.getByText(expectedSettings.address, { exact: true })).toBeVisible();
  await expect(page.locator("#visit").getByText(expectedSettings.hours, { exact: true })).toBeVisible();

  await page.getByLabel("Language").selectOption("ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.getByRole("link", { name: `${expectedSettings.name} home` })).toBeVisible();
  await expect(page.getByText(expectedSettings.address, { exact: true })).toBeVisible();
  await expect(page.locator("#visit").getByText(expectedSettings.hours, { exact: true })).toBeVisible();

  await page.goto(`${baseURL}/menu`);
  await expect(page.getByRole("link", { name: `${expectedSettings.name} home` })).toBeVisible();
  await expect(page.locator("#menu").getByText(expectedSettings.hours, { exact: true })).toBeVisible();
});

test("settings APIs enforce authorization and origin, and invalid values leave saved settings unchanged", async ({ page, diagnostics }) => {
  await page.goto(`${baseURL}/menu`);
  diagnostics.expectedHttpResponses.push({ path: "/api/admin/catalog", status: 401, count: 2 }, { path: "/api/admin/catalog", status: 400, count: 2 });
  expect((await page.goto(`${baseURL}/admin/restaurant`))?.status()).toBe(200);
  await expect(page).toHaveURL(`${baseURL}/admin/login`);
  expect((await apiRequest(page, "GET")).status).toBe(401);
  expect((await apiRequest(page, "PUT", {})).status).toBe(401);
  expect((await page.request.get(`${baseURL}/api/catalog`)).status()).toBe(200);

  await login(page);
  const before = await savedCatalog();
  await page.goto(`${baseURL}/admin/restaurant`);
  let invalidUiSaveSent = false;
  const recordInvalidUiSave = (request: import("@playwright/test").Request) => {
    if (new URL(request.url()).pathname === "/api/admin/catalog" && request.method() === "PUT") invalidUiSaveSent = true;
  };
  page.on("request", recordInvalidUiSave);
  await page.getByLabel("Website address").fill("http://outside.example.test");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.locator("main [role='alert']")).toContainText("Enter a full HTTPS public URL, or leave it blank.");
  expect(invalidUiSaveSent).toBe(false);
  page.off("request", recordInvalidUiSave);

  const invalidUrl = structuredClone(before.catalog);
  invalidUrl.settings.publicUrl = "http://outside.example.test";
  const overlongName = structuredClone(before.catalog);
  overlongName.settings.name = "R".repeat(101);
  for (const payload of [invalidUrl, overlongName]) {
    const invalid = await apiRequest(page, "PUT", payload);
    expect(invalid.status).toBe(400);
    expect(typeof invalid.body.error).toBe("string");
  }

  await page.goto(attackerOrigin);
  const crossOrigin = await page.request.put(`${baseURL}/api/admin/catalog`, {
    headers: { origin: attackerOrigin, "content-type": "application/json" },
    data: before.catalog,
  });
  expect(crossOrigin.status()).toBe(403);
  expect((await crossOrigin.json()).error).toBe("This request must come from the same website.");

  const after = await savedCatalog();
  expect(after.revision).toBe(before.revision);
  expect(after.catalog).toEqual(before.catalog);
});
