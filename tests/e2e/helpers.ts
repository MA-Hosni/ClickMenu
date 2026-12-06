import { expect, type Page, type TestInfo } from "@playwright/test";

export type BrowserDiagnostics = {
  pageErrors: string[];
  consoleErrors: string[];
  failedRequests: string[];
  expectedNavigationAborts: string[];
  serverErrors: string[];
  hydrationErrors: string[];
  httpErrors: string[];
  expectedHttpResponses: Array<{ path: string; status: number; count: number }>;
};

export function redactTableTokenReferences(value: string) {
  return value.replace(/(\/t\/)[A-Za-z0-9_-]{43}/gu, "$1[redacted-test-token]");
}

export function isExpectedNavigationCancellation(input: {
  errorText: string;
  requestOrigin: string;
  pageOrigin: string;
  requestBelongsToMainFrame: boolean;
  navigationWasExplicitlyStarted: boolean;
  navigationRequestObserved: boolean;
  navigationCommittedFromRequestDocument: boolean;
  navigationIsMainFrame: boolean;
}) {
  return input.errorText === "net::ERR_ABORTED"
    && input.requestOrigin === input.pageOrigin
    && input.requestBelongsToMainFrame
    && input.navigationWasExplicitlyStarted
    && input.navigationRequestObserved
    && input.navigationCommittedFromRequestDocument
    && input.navigationIsMainFrame
}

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
  const expectedResponses = diagnostics.expectedHttpResponses.map((entry) => ({ ...entry }));
  const expectedConsole = diagnostics.expectedHttpResponses.map((entry) => ({ ...entry }));
  const unexpectedConsoleErrors = diagnostics.consoleErrors.filter((entry) => {
    const expectedEntry = expectedConsole.find((candidate) => candidate.path && entry.endsWith(` ${candidate.path}`) && entry.includes(String(candidate.status)) && candidate.count > 0);
    if (!expectedEntry) return true;
    expectedEntry.count -= 1;
    return false;
  });
  const unexpectedHttpErrors = diagnostics.httpErrors.filter((entry) => {
    const match = /^(\d+) ([^?]+)/u.exec(entry);
    if (!match) return true;
    const expectedEntry = expectedResponses.find((candidate) => candidate.status === Number(match[1]) && candidate.path === match[2] && candidate.count > 0);
    if (!expectedEntry) return true;
    expectedEntry.count -= 1;
    return false;
  });
  const unexpectedServerErrors = diagnostics.serverErrors.filter((entry) => {
    const match = /^(\d+) ([^?]+)/u.exec(entry);
    return !match || !diagnostics.expectedHttpResponses.some((candidate) => candidate.status === Number(match[1]) && candidate.path === match[2]);
  });
  expect({
    ...diagnostics,
    consoleErrors: unexpectedConsoleErrors,
    httpErrors: unexpectedHttpErrors,
    serverErrors: unexpectedServerErrors,
    expectedNavigationAborts: diagnostics.expectedNavigationAborts,
    expectedHttpResponses: diagnostics.expectedHttpResponses,
  }, "Unexpected browser diagnostics").toEqual({
    pageErrors: [],
    consoleErrors: [],
    failedRequests: [],
    expectedNavigationAborts: diagnostics.expectedNavigationAborts,
    httpErrors: [],
    serverErrors: [],
    hydrationErrors: [],
    expectedHttpResponses: diagnostics.expectedHttpResponses,
  });
  expect(expectedResponses.filter((entry) => entry.count > 0), "Expected HTTP responses were not observed").toEqual([]);
}
