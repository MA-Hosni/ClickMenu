import { defineConfig } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";

const baseURL = process.env.CLICKMENU_ORDER_MANAGEMENT_BASE_URL;
const resultsDirectory = process.env.CLICKMENU_ORDER_MANAGEMENT_RESULTS_DIR;

if (!/^http:\/\/127\.0\.0\.1:\d+$/u.test(baseURL ?? "") || !resultsDirectory || !path.isAbsolute(resultsDirectory)) {
  throw new Error("Run order management tests through tests/e2e/run-app-health.mjs --order-management.");
}

export default defineConfig({
  testDir: path.dirname(fileURLToPath(import.meta.url)),
  testMatch: "order-management.spec.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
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
    screenshot: "off",
    video: "off",
    trace: "off",
  },
});
