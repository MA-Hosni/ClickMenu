import { expect, type Page, type TestInfo } from "@playwright/test";

export type BrowserDiagnostics = {
  pageErrors: string[];
  consoleErrors: string[];
  failedRequests: string[];
  serverErrors: string[];
  hydrationErrors: string[];
};

export async function navigateTo(page: Page, route: string) {
  if (!route.startsWith("/") || route.startsWith("//")) {
    throw new Error("Browser routes must be absolute paths on the configured origin.");
  }
  const response = await page.goto(route);
  await waitForPageReady(page);
  return response;
}

export async function waitForPageReady(page: Page) {
  await page.waitForLoadState("domcontentloaded");
  await page.locator("body").waitFor({ state: "visible" });
}

export async function captureScreenshot(page: Page, testInfo: TestInfo, name: string) {
  const safeName = name.replace(/[^A-Za-z0-9_-]/gu, "-");
  if (!safeName) throw new Error("Screenshot name must contain a letter or number.");
  const screenshotPath = testInfo.outputPath(`${safeName}.png`);
  await page.screenshot({ path: screenshotPath, fullPage: true });
  return screenshotPath;
}

export async function getViewportMetrics(page: Page) {
  return page.evaluate(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
    documentWidth: document.documentElement.scrollWidth,
    documentHeight: document.documentElement.scrollHeight,
    hasHorizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
  }));
}

export function assertNoBrowserDiagnostics(diagnostics: BrowserDiagnostics) {
  expect(diagnostics, "Unexpected browser diagnostics").toEqual({
    pageErrors: [],
    consoleErrors: [],
    failedRequests: [],
    serverErrors: [],
    hydrationErrors: [],
  });
}
