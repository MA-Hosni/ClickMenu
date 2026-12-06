import { test, expect } from "./fixtures";
import { getViewportMetrics, navigateTo, captureScreenshot } from "./helpers";

test("home and menu routes show the saved public catalog", async ({ page }) => {
  for (const route of ["/", "/menu"]) {
    const response = await navigateTo(page, route);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("link", { name: "ClickMenu E2E Cafe home" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Test dish", exact: true })).toBeVisible();
    await expect(page.getByText("Test category", { exact: true })).toBeVisible();
    await expect(page.locator("#menu").getByText("Daily, test hours", { exact: true })).toBeVisible();
  }
});

test("category navigation filters dishes and dish details show localized extras and prices", async ({ page }) => {
  await navigateTo(page, "/menu");
  await page.getByRole("button", { name: "Test category", exact: true }).click();
  await expect(page.getByRole("button", { name: "Test category", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { name: "Second test dish" })).toBeVisible();

  await page.getByRole("button", { name: "Make it yours: Test dish" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Test dish" })).toBeVisible();
  await expect(dialog).toContainText("Fluffy test pancakes");
  await expect(dialog).toContainText("Oat milk");
  await expect(dialog).toContainText("+0.800 TND");
  await expect(dialog).toContainText("Extra shot");
  await expect(dialog).toContainText("+0.400 TND");
  await expect(dialog.locator("input[type=checkbox]")).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Increase quantity" })).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: /Add/u })).toHaveCount(0);
  await expect.poll(() => dialog.locator('img[alt="Test dish"]').evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await captureScreenshot(page, test.info(), "public-dish-details");
});

test("unavailable dishes remain inspectable and visibly marked sold out", async ({ page }) => {
  await navigateTo(page, "/menu");
  await page.getByRole("button", { name: "Limited items", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Sold out tart" })).toBeVisible();
  await expect(page.getByText("Sold out today", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Make it yours: Sold out tart" }).click();
  await expect(page.getByRole("dialog")).toContainText("Sold out today");
});

test("public visitors have no cart controls and order intake rejects direct submissions", async ({ page, request }) => {
  await navigateTo(page, "/");
  await expect(page.getByRole("button", { name: /Your order/u })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Add/u })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Increase quantity" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Decrease quantity" })).toHaveCount(0);

  const response = await request.post("/api/dine-in/orders", {
    headers: { "idempotency-key": "public-menu-browser-test" },
    data: {},
  });
  expect(response.status()).toBe(503);
  expect(await response.json()).toEqual({ error: "Ordering is temporarily unavailable." });
});

test("English and Arabic layouts fit desktop, tablet, and mobile viewports", async ({ page }) => {
  await navigateTo(page, "/menu");
  for (const locale of [
    { value: "en", direction: "ltr", category: "Test category", dish: "Test dish" },
    { value: "ar", direction: "rtl", category: "قسم تجريبي", dish: "طبق تجريبي" },
  ]) {
    await page.getByLabel("Language").selectOption(locale.value);
    await expect.poll(() => page.locator("html").getAttribute("lang")).toBe(locale.value);
    await expect.poll(() => page.locator("html").getAttribute("dir")).toBe(locale.direction);
    await expect(page.getByRole("heading", { name: locale.dish, exact: true })).toBeVisible();
    await page.getByRole("button", { name: locale.category, exact: true }).click();

    for (const viewport of [{ width: 1280, height: 900 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(viewport);
      const metrics = await getViewportMetrics(page);
      const overflowElements = metrics.hasHorizontalOverflow
        ? await page.locator("body *").evaluateAll((elements) => elements.map((element) => {
            const rect = element.getBoundingClientRect();
            const style = getComputedStyle(element);
            return {
              tag: element.tagName.toLowerCase(),
              id: element.id,
              className: typeof element.className === "string" ? element.className : "",
              text: element.textContent?.trim().slice(0, 48) ?? "",
              left: Math.round(rect.left * 100) / 100,
              right: Math.round(rect.right * 100) / 100,
              marginInlineEnd: style.marginInlineEnd,
              paddingInlineEnd: style.paddingInlineEnd,
            };
          }).filter((element) => element.left < 0 || element.right > window.innerWidth))
        : [];
      expect(metrics.hasHorizontalOverflow, `${locale.value} document width ${metrics.documentWidth}px overflows ${viewport.width}px; elements: ${JSON.stringify(overflowElements)}`).toBe(false);
      await expect(page.getByRole("button", { name: locale.category, exact: true })).toBeVisible();
      if (locale.value === "ar" && viewport.width === 390)
        await captureScreenshot(page, test.info(), "public-menu-arabic-mobile");
    }
  }
});
