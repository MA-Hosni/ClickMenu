import { defineConfig } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";

const baseURL = process.env.CLICKMENU_TABLE_ORDERING_BASE_URL;
const resultsDirectory = process.env.CLICKMENU_TABLE_ORDERING_RESULTS_DIR;

if (!/^http:\/\/127\.0\.0\.1:\d+$/u.test(baseURL ?? "")) {
  throw new Error("Run table-ordering tests through tests/e2e/run-app-health.mjs --table-ordering.");
}
if (!resultsDirectory || !path.isAbsolute(resultsDirectory)) {
  throw new Error("Run table-ordering tests through tests/e2e/run-app-health.mjs --table-ordering.");
}

export default defineConfig({
  testDir: path.dirname(fileURLToPath(import.meta.url)),
  testMatch: "table-ordering.spec.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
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
    video: "retain-on-failure",
    trace: "retain-on-failure",
  },
});
