import { stat } from "node:fs/promises";
import { test, expect } from "./fixtures";
import { captureScreenshot, getViewportMetrics, navigateTo, redactTableTokenReferences } from "./helpers";

test("browser diagnostics redact 32-byte table tokens from route URLs", () => {
  const token = "A".repeat(43);
  expect(redactTableTokenReferences(`GET http://127.0.0.1:3000/t/${token}?view=menu`))
    .toBe("GET http://127.0.0.1:3000/t/[redacted-test-token]?view=menu");
  expect(redactTableTokenReferences("GET http://127.0.0.1:3000/api/admin/tables"))
    .toBe("GET http://127.0.0.1:3000/api/admin/tables");
});

test("route and viewport helpers report the isolated infrastructure page", async ({ page }) => {
  const response = await navigateTo(page, "/");

  expect(response?.status()).toBe(200);
  const metrics = await getViewportMetrics(page);
  expect(metrics.width).toBeGreaterThan(0);
  expect(metrics.height).toBeGreaterThan(0);
  expect(metrics.hasHorizontalOverflow).toBe(false);
});

test("screenshot helper saves the current page in the test output directory", async ({ page }, testInfo) => {
  await navigateTo(page, "/");
  const screenshotPath = await captureScreenshot(page, testInfo, "infrastructure-smoke");
  expect((await stat(screenshotPath)).size).toBeGreaterThan(0);
});

test("route helper rejects cross-origin and malformed route inputs", async ({ page }) => {
  await expect(navigateTo(page, "//example.com/")).rejects.toThrow(/configured origin/u);
  await expect(navigateTo(page, "https://example.com/")).rejects.toThrow(/configured origin/u);
});

test("expected 404 responses are observable without being treated as browser errors", async ({ page, diagnostics }) => {
  diagnostics.expectedHttpResponses.push({ path: "/not-found", status: 404, count: 1 });
  await navigateTo(page, "/");
  const status = await page.evaluate(async () => (await fetch("/not-found")).status);
  expect(status).toBe(404);
});
