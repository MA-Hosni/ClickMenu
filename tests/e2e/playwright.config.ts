import { defineConfig } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";

const baseURL = process.env.CLICKMENU_E2E_BASE_URL;
const resultsDirectory = process.env.CLICKMENU_E2E_RESULTS_DIR;

if (!/^http:\/\/127\.0\.0\.1:\d+$/u.test(baseURL ?? "")) {
  throw new Error("Run browser smoke tests through tests/e2e/run-smoke.mjs.");
}
if (!resultsDirectory || !path.isAbsolute(resultsDirectory)) {
  throw new Error("Run browser smoke tests through tests/e2e/run-smoke.mjs.");
}

export default defineConfig({
  testDir: path.dirname(fileURLToPath(import.meta.url)),
  testMatch: ["smoke.spec.ts", "helpers.spec.ts"],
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
