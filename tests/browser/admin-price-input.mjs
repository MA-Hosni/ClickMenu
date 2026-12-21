// Run after npm run build. Serve only the prerendered page, static assets and fixture APIs.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium, expect } from "@playwright/test";
import { createTestCatalog } from "../support/catalog-fixture.mjs";

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  let saved = { ...createTestCatalog(), revision: 1 };
  const writes = [];
  const origin = "http://127.0.0.1:34567";
  await page.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/api/me") return route.fulfill({ json: { user: { name: "Admin" } } });
    if (url.pathname === "/api/admin/catalog/review") return route.fulfill({ json: { revision: saved.revision } });
    if (url.pathname === "/api/admin/catalog") {
      if (route.request().method() === "PUT") {
        const catalog = route.request().postDataJSON();
        writes.push(catalog);
        saved = { ...catalog, revision: saved.revision + 1 };
      }
      return route.fulfill({ json: saved });
    }
    if (url.pathname === "/admin/menu" && route.request().isNavigationRequest()) {
      return route.fulfill({ path: ".next/server/app/admin/menu.html", contentType: "text/html" });
    }
    if (url.pathname.startsWith("/_next/static/")) {
      const asset = url.pathname.slice("/_next/".length);
      const body = await readFile(new URL(`../../.next/${asset}`, import.meta.url));
      return route.fulfill({ body, contentType: asset.endsWith(".js") ? "text/javascript" : "text/css" });
    }
    return route.fulfill({ status: 404 });
  });
  await page.goto(origin + "/admin/menu");
  const button = name => page.getByRole("button", { name, exact: true });
  const dish = page.getByRole("textbox", { name: /^Price \(TND\)/ });
  const extras = page.getByRole("textbox", { name: /^Extra \(TND\)/ });
  await button("Edit").first().click();
  await dish.fill("");
  await dish.press("Tab");
  await expect(dish).toHaveValue("");
  await expect(dish).toHaveAccessibleDescription(/Enter a price/);
  await button("Save changes").press("Enter");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Test dish");
  assert.equal(writes.length, 0);

  await dish.fill("12.");
  await expect(dish).toHaveValue("12.");
  await dish.pressSequentially("3456");
  await button("Save changes").click();
  await expect(dish).toHaveValue("12.3456");
  await expect(dish).toHaveAccessibleDescription(/three decimal places/);
  await button("Done editing").click();
  await button("Edit").nth(1).click();
  await expect(dish).toHaveValue("4.200");
  await button("Save changes").click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Test dish");
  assert.equal(writes.length, 0);
  await button("Back to dishes").click();
  await button("Edit").first().click();
  await expect(dish).toHaveValue("12.3456");
  await dish.fill("12.345");
  await button("Save changes").click();
  await expect(button("Saved")).toBeVisible();
  assert.equal(writes[0].items[0].price, 12345);

  await extras.nth(1).fill("");
  await extras.nth(1).press("Tab");
  await expect(extras.nth(1)).toHaveAccessibleDescription(/Enter a price/);
  await extras.nth(1).fill("0.1234");
  await button("Remove Test option").click();
  await expect(extras).toHaveCount(1);
  await expect(extras).toHaveValue("0.1234");
  await button("Save changes").click();
  await expect(extras).toHaveAccessibleDescription(/three decimal places/);
  assert.equal(writes.length, 1);
  await extras.fill("0");
  await button("Save changes").click();
  await expect(button("Saved")).toBeVisible();
  assert.deepEqual(writes[1].items[0].options.map(({ id, price }) => [id, price]), [["second-test-option", 0]]);

  await extras.fill("1,5");
  await button("Save changes").click();
  await expect(extras).toHaveAccessibleDescription(/decimal point/);
  await button("Retry loading").click();
  await page.keyboard.press("Escape")
  await expect(extras).toHaveValue("1,5");
  await button("Retry loading").click();
  await page.getByRole("dialog").last().getByRole("button").last().click()
  await button("Edit").first().click();
  await expect(extras).toHaveValue("0");
  await extras.fill("0.0001");
  await extras.press("Tab");
  await page.getByLabel("Dashboard language").selectOption("fr");
  await expect(page.getByRole("textbox", { name: /^Supplément/ })).toHaveAccessibleDescription("Utilisez au maximum trois décimales.");
  await page.getByLabel("Langue du tableau de bord").selectOption("ar");
  await expect(page.getByRole("textbox", { name: /^الإضافة/ })).toHaveAccessibleDescription("استخدم ثلاث خانات عشرية على الأكثر.");
  assert.equal(writes.length, 2);
  console.log("Passed Chromium admin dish and option input, save, navigation, removal and reload checks.");
} finally {
  await browser.close();
}
