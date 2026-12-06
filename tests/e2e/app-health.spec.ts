import { test, expect } from "./fixtures";

test("ClickMenu development health route responds successfully", async ({ page, diagnostics }) => {
  const token = process.env.CLICKMENU_APP_HEALTH_TOKEN;
  const baseURL = process.env.CLICKMENU_APP_HEALTH_BASE_URL;
  if (!token || !baseURL) throw new Error("The isolated runner did not provide health-test configuration.");

  await page.setExtraHTTPHeaders({ "x-clickmenu-browser-health": token });
  const response = await page.goto(`${baseURL}/browser-test/health`);

  expect(response?.status()).toBe(200);
  await expect(page.locator("body")).toContainText('"ready":true');
  expect(diagnostics).toEqual({
    pageErrors: [],
    consoleErrors: [],
    failedRequests: [],
    serverErrors: [],
    hydrationErrors: [],
  });
});
