import { test as base, expect } from "@playwright/test";
import { assertNoBrowserDiagnostics, type BrowserDiagnostics } from "./helpers";

export const test = base.extend<{ diagnostics: BrowserDiagnostics }>({
  diagnostics: async ({ page }, provide) => {
    const diagnostics: BrowserDiagnostics = {
      pageErrors: [],
      consoleErrors: [],
      failedRequests: [],
      serverErrors: [],
      hydrationErrors: [],
    };
    page.on("pageerror", (error) => diagnostics.pageErrors.push(error.message));
    page.on("console", (message) => {
      if (message.type() !== "error") return;
      const value = message.text();
      diagnostics.consoleErrors.push(value);
      if (/hydration|did not match|server html|server-rendered html|hydrating/iu.test(value)) {
        diagnostics.hydrationErrors.push(value);
      }
    });
    page.on("requestfailed", (request) => {
      diagnostics.failedRequests.push(`${request.method()} ${request.url()}: ${request.failure()?.errorText ?? "request failed"}`);
    });
    page.on("response", (response) => {
      if (response.status() >= 500) {
        diagnostics.serverErrors.push(`${response.status()} ${response.url()}`);
      }
    });

    await provide(diagnostics);

    assertNoBrowserDiagnostics(diagnostics);
  },
});

export { expect };
