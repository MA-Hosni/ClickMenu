import { Pool } from "pg";
import { test, expect } from "./fixtures";
import { createAdminMenuCatalog } from "../support/admin-menu-fixture.mjs";

const baseURL = process.env.CLICKMENU_ADMIN_MENU_BASE_URL;
const adminPassword = process.env.CLICKMENU_ADMIN_MENU_PASSWORD;
const databaseURL = process.env.CLICKMENU_ADMIN_MENU_DATABASE_URL;
if (!baseURL || !adminPassword || !databaseURL) {
  throw new Error("Admin-menu tests require the isolated app runner environment.");
}
const testAdminPassword: string = adminPassword;

const pool = new Pool({ connectionString: databaseURL, ssl: false, max: 1, connectionTimeoutMillis: 3_000 });

test.beforeEach(async () => {
  const catalog = createAdminMenuCatalog();
  const now = Date.now();
  const result = await pool.query(
    "UPDATE restaurant_catalogs SET payload = $1, revision = 1, updated_at = $2, price_reviewed_revision = 1, price_reviewed_at = $2 WHERE id = 1",
    [JSON.stringify(catalog), now],
  );
  expect(result.rowCount).toBe(1);
});

test.afterAll(async () => {
  await pool.end();
});

async function login(page: import("@playwright/test").Page) {
  await page.goto(`${baseURL}/admin/login`);
  await page.getByLabel("Password").fill(testAdminPassword);
  const response = page.waitForResponse((candidate) =>
    new URL(candidate.url()).pathname === "/api/auth/login" && candidate.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Sign in" }).click();
  expect((await response).status()).toBe(200);
  await expect(page).toHaveURL(`${baseURL}/admin/menu`);
}

async function apiRequest(
  page: import("@playwright/test").Page,
  route: string,
  method: "GET" | "PUT",
  payload?: unknown,
) {
  return page.evaluate(async ({ pathname, verb, body }) => {
    const response = await fetch(pathname, {
      method: verb,
      ...(body === undefined ? {} : {
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
    });
    return { status: response.status, body: await response.json() as Record<string, unknown> };
  }, { pathname: route, verb: method, body: payload });
}

async function savedCatalog() {
  const result = await pool.query("SELECT revision, payload FROM restaurant_catalogs WHERE id = 1");
  expect(result.rowCount).toBe(1);
  return { revision: result.rows[0].revision as number, catalog: JSON.parse(result.rows[0].payload as string) as ReturnType<typeof createAdminMenuCatalog> };
}

async function saveChanges(page: import("@playwright/test").Page) {
  const response = page.waitForResponse((candidate) =>
    new URL(candidate.url()).pathname === "/api/admin/catalog" && candidate.request().method() === "PUT",
  );
  await page.getByRole("button", { name: "Save changes" }).click();
  expect((await response).status()).toBe(200);
  await expect(page.getByText("Your menu is saved. Customers can see the latest version.", { exact: true })).toBeVisible();
}

test("admin authorization and catalog validation protect the saved baseline", async ({ page, diagnostics }) => {
  await page.goto(`${baseURL}/menu`);
  diagnostics.expectedHttpResponses.push(
    { path: "/api/admin/catalog", status: 401, count: 2 },
    { path: "/api/admin/catalog", status: 400, count: 4 },
  );
  expect((await apiRequest(page, "/api/admin/catalog", "GET")).status).toBe(401);
  expect((await apiRequest(page, "/api/admin/catalog", "PUT", {})).status).toBe(401);

  await login(page);
  const before = await savedCatalog();
  const invalidPayloads = [
    { ...structuredClone(before.catalog), items: before.catalog.items.map((item, index) => index === 0 ? { ...item, price: -1 } : item) },
    { ...structuredClone(before.catalog), items: before.catalog.items.map((item, index) => index === 0 ? { ...item, price: 1200.5 } : item) },
    { ...structuredClone(before.catalog), items: before.catalog.items.map((item, index) => index === 0 ? { ...item, category: "missing-category" } : item) },
    { ...structuredClone(before.catalog), categories: before.catalog.categories.map((category, index) => index === 1 ? { ...category, id: before.catalog.categories[0].id } : category) },
  ];
  for (const payload of invalidPayloads) {
    const result = await apiRequest(page, "/api/admin/catalog", "PUT", payload);
    expect(result.status).toBe(400);
    expect(typeof result.body.error).toBe("string");
  }

  const after = await savedCatalog();
  expect(after.revision).toBe(before.revision);
  expect(after.catalog).toEqual(before.catalog);
});

test("categories can be localized, reordered, and deleted only when empty", async ({ page }) => {
  await login(page);
  await page.goto(`${baseURL}/admin/categories`);

  await page.getByRole("button", { name: "Add section" }).click();
  await page.getByRole("textbox", { name: "English" }).nth(3).fill("Breakfast");
  await page.getByRole("textbox", { name: "French" }).nth(3).fill("Petit déjeuner");
  await page.getByRole("textbox", { name: "Arabic" }).nth(3).fill("فطور");
  await page.getByRole("textbox", { name: "English" }).nth(0).fill("All-day brunch");
  await page.getByRole("textbox", { name: "French" }).nth(0).fill("Brunch toute la journée");
  await page.getByRole("textbox", { name: "Arabic" }).nth(0).fill("برانش طوال اليوم");

  for (let move = 0; move < 3; move++)
    await page.getByRole("button", { name: "Move Breakfast up" }).click();
  await expect(page.getByRole("button", { name: "Delete All-day brunch" })).toBeDisabled();

  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: "Delete Sides" }).click();
  await saveChanges(page);

  await page.reload();
  const englishNames = page.getByRole("textbox", { name: "English" });
  const frenchNames = page.getByRole("textbox", { name: "French" });
  const arabicNames = page.getByRole("textbox", { name: "Arabic" });
  await expect(englishNames).toHaveCount(3);
  await expect(englishNames.nth(0)).toHaveValue("Breakfast");
  await expect(englishNames.nth(1)).toHaveValue("All-day brunch");
  await expect(englishNames.nth(2)).toHaveValue("Cold drinks");
  await expect(frenchNames.nth(0)).toHaveValue("Petit déjeuner");
  await expect(frenchNames.nth(1)).toHaveValue("Brunch toute la journée");
  await expect(arabicNames.nth(0)).toHaveValue("فطور");
  await expect(arabicNames.nth(1)).toHaveValue("برانش طوال اليوم");

  const persisted = await savedCatalog();
  expect(persisted.revision).toBe(2);
  expect(persisted.catalog.categories.map((category) => category.name.en)).toEqual([
    "Breakfast",
    "All-day brunch",
    "Cold drinks",
  ]);
  expect(persisted.catalog.items.every((item) => item.category === "test-category")).toBe(true);
});

test("dishes and extras persist, appear in both public languages, and can be removed", async ({ page }) => {
  await login(page);
  await page.getByRole("button", { name: "Add dish" }).click();

  await page.getByLabel("Dish name · English").fill("Seasonal Bowl");
  await page.getByLabel("Description").fill("A fresh test bowl.");
  await page.getByLabel("Price (TND)").fill("11.25");
  await page.getByLabel("Section").selectOption("test-category");
  await page.getByRole("button", { name: "Add extra" }).click();
  await page.getByLabel("Name · EN", { exact: true }).fill("Roasted nuts");
  await page.getByLabel("Extra (TND)").fill("0.75");
  await page.getByRole("button", { name: "Français" }).click();
  await page.getByLabel("Dish name · Français").fill("Bol du jour");
  await page.getByLabel("Description").fill("Un bol frais de test.");
  await page.getByLabel("Name · FR", { exact: true }).fill("Noix grillées");
  await page.getByRole("button", { name: "العربية" }).click();
  await page.getByLabel("Dish name · العربية").fill("طبق اليوم");
  await page.getByLabel("Description").fill("طبق طازج للاختبار.");
  await page.getByLabel("Name · AR", { exact: true }).fill("مكسرات محمصة");
  await page.getByRole("button", { name: "English" }).click();
  await saveChanges(page);

  let stored = await savedCatalog();
  let dish = stored.catalog.items.find((item) => item.name.en === "Seasonal Bowl");
  expect(dish).toMatchObject({ category: "test-category", price: 11_250, available: true });
  expect(dish?.description).toEqual({ en: "A fresh test bowl.", fr: "Un bol frais de test.", ar: "طبق طازج للاختبار." });
  expect(dish?.options).toEqual([{ id: expect.any(String), label: { en: "Roasted nuts", fr: "Noix grillées", ar: "مكسرات محمصة" }, price: 750 }]);

  await page.reload();
  await page.getByRole("searchbox", { name: "Search dishes" }).fill("Seasonal Bowl");
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByLabel("Dish name · English").fill("Citrus Bowl");
  await page.getByLabel("Description").fill("A fresh bowl with citrus.");
  await page.getByLabel("Price (TND)").fill("13.75");
  await page.getByLabel("Section").selectOption("e2e-drinks");
  await page.getByLabel("Available to order").uncheck();
  await page.getByLabel("Name · EN", { exact: true }).fill("Citrus glaze");
  await page.getByLabel("Extra (TND)").fill("1.25");
  await page.getByRole("button", { name: "Français" }).click();
  await page.getByLabel("Dish name · Français").fill("Bol aux agrumes");
  await page.getByLabel("Description").fill("Un bol frais aux agrumes.");
  await page.getByLabel("Name · FR", { exact: true }).fill("Glaçage aux agrumes");
  await page.getByRole("button", { name: "العربية" }).click();
  await page.getByLabel("Dish name · العربية").fill("وعاء الحمضيات");
  await page.getByLabel("Description").fill("وعاء طازج بالحمضيات.");
  await page.getByLabel("Name · AR", { exact: true }).fill("صلصة الحمضيات");
  await page.getByRole("button", { name: "English" }).click();
  await saveChanges(page);

  stored = await savedCatalog();
  dish = stored.catalog.items.find((item) => item.name.en === "Citrus Bowl");
  expect(dish).toMatchObject({ category: "e2e-drinks", price: 13_750, available: false });
  expect(dish?.description).toEqual({ en: "A fresh bowl with citrus.", fr: "Un bol frais aux agrumes.", ar: "وعاء طازج بالحمضيات." });
  expect(dish?.options[0]).toMatchObject({ label: { en: "Citrus glaze", fr: "Glaçage aux agrumes", ar: "صلصة الحمضيات" }, price: 1_250 });

  await page.reload();
  await page.getByRole("searchbox", { name: "Search dishes" }).fill("Citrus Bowl");
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page.getByLabel("Dish name · English")).toHaveValue("Citrus Bowl");
  await expect(page.getByLabel("Price (TND)")).toHaveValue("13.750");
  await expect(page.getByLabel("Section")).toHaveValue("e2e-drinks");
  await expect(page.getByLabel("Available to order")).not.toBeChecked();
  await expect(page.getByLabel("Name · EN", { exact: true })).toHaveValue("Citrus glaze");
  await page.goto(`${baseURL}/menu`);
  const language = page.getByLabel("Language");
  await language.selectOption("en");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await page.getByRole("button", { name: "Cold drinks", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Citrus Bowl", exact: true })).toBeVisible();
  await expect(page.getByText("A fresh bowl with citrus.", { exact: true })).toBeVisible();
  await expect(page.getByText("13.750 TND", { exact: true })).toBeVisible();
  await expect(page.getByText("Sold out today", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Make it yours: Citrus Bowl" }).click();
  let details = page.getByRole("dialog");
  await expect(details).toContainText("Citrus glaze");
  await expect(details).toContainText("+1.250 TND");
  await expect(details.getByRole("checkbox")).toHaveCount(0);
  await expect(details.getByRole("button", { name: "Increase quantity" })).toHaveCount(0);
  await page.keyboard.press("Escape");

  await language.selectOption("ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.getByRole("button", { name: "مشروبات باردة", exact: true }).click();
  await expect(page.getByRole("heading", { name: "وعاء الحمضيات", exact: true })).toBeVisible();
  await expect(page.getByText("وعاء طازج بالحمضيات.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /وعاء الحمضيات/u }).click();
  details = page.getByRole("dialog");
  await expect(details).toContainText("صلصة الحمضيات");
  await expect(details).toContainText("نفد اليوم");
  await expect(page.getByRole("button", { name: /Your order|إضافة إلى الطلب/u })).toHaveCount(0);
  await page.keyboard.press("Escape");

  await page.goto(`${baseURL}/admin/menu`);
  await page.getByRole("searchbox", { name: "Search dishes" }).fill("Citrus Bowl");
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: "Delete dish" }).click();
  await saveChanges(page);
  stored = await savedCatalog();
  expect(stored.catalog.items).toHaveLength(2);
  expect(stored.catalog.items.some((item) => item.name.en === "Citrus Bowl")).toBe(false);
  await page.goto(`${baseURL}/menu`);
  await expect(page.getByRole("heading", { name: "Citrus Bowl", exact: true })).toHaveCount(0);
});
