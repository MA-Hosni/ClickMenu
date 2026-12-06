import { defineConfig } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";

const baseURL = process.env.CLICKMENU_ADMIN_MENU_BASE_URL;
const resultsDirectory = process.env.CLICKMENU_ADMIN_MENU_RESULTS_DIR;

if (!/^http:\/\/127\.0\.0\.1:\d+$/u.test(baseURL ?? "")) {
  throw new Error("Run admin-menu tests through tests/e2e/run-app-health.mjs --admin-menu.");
}
if (!resultsDirectory || !path.isAbsolute(resultsDirectory)) {
  throw new Error("Run admin-menu tests through tests/e2e/run-app-health.mjs --admin-menu.");
}

export default defineConfig({
  testDir: path.dirname(fileURLToPath(import.meta.url)),
  testMatch: "admin-menu.spec.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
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
