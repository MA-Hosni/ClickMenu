import { defineConfig } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";

const baseURL = process.env.CLICKMENU_APP_HEALTH_BASE_URL;
const resultsDirectory = process.env.CLICKMENU_APP_HEALTH_RESULTS_DIR;

if (!/^http:\/\/127\.0\.0\.1:\d+$/u.test(baseURL ?? "")) {
  throw new Error("Run app health tests through tests/e2e/run-app-health.mjs.");
}
if (!resultsDirectory || !path.isAbsolute(resultsDirectory)) {
  throw new Error("Run app health tests through tests/e2e/run-app-health.mjs.");
}

export default defineConfig({
  testDir: path.dirname(fileURLToPath(import.meta.url)),
  testMatch: "app-health.spec.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 30_000,
  expect: { timeout: 5_000 },
  reporter: [
    ["list"],
    ["html", { outputFolder: path.join(resultsDirectory, "html"), open: "never" }],
  ],
  outputDir: path.join(resultsDirectory, "artifacts"),
  use: {
    baseURL,
    browserName: "chromium",
    channel: "chrome",
    headless: true,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
});
