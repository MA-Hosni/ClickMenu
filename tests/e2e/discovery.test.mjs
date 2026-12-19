import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import test from "node:test"

function discover(config, prefix) {
  const dir = mkdtempSync(path.join(tmpdir(), "clickmenu-playwright-results-"))
  try {
    const result = spawnSync(process.execPath, [
      "node_modules/@playwright/test/cli.js", "test", "--config", config, "--list", "--reporter=json",
    ], {
      encoding: "utf8", timeout: 30000, maxBuffer: 8 * 1024 * 1024,
      env: { ...process.env, [prefix + "_BASE_URL"]: "http://127.0.0.1:1", [prefix + "_RESULTS_DIR"]: dir },
    })
    if (result.error) throw result.error
    assert.equal(result.status, 0, result.stderr)
    return JSON.parse(result.stdout).suites.flatMap(suite =>
      suite.specs.map(spec => [path.basename(spec.file), spec.title]))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

test("Playwright isolates infrastructure smoke from application health and discovers checkout", () => {
  const smoke = discover("tests/e2e/playwright.config.ts", "CLICKMENU_E2E")
  const health = discover("tests/e2e/app-health.config.ts", "CLICKMENU_APP_HEALTH")
  const checkout = discover("tests/browser/playwright.config.mjs", "CLICKMENU_CHECKOUT_BROWSER")
  const files = tests => new Set(tests.map(([file]) => file))
  assert.deepEqual(files(smoke), new Set(["helpers.spec.ts", "smoke.spec.ts"]))
  assert.deepEqual(files(health), new Set(["app-health.spec.ts"]))
  for (const title of [
    "route and viewport helpers report the isolated infrastructure page",
    "screenshot helper saves the current page in the test output directory",
    "route helper rejects cross-origin and malformed route inputs",
    "expected 404 responses are observable without being treated as browser errors",
  ]) assert.ok(smoke.some(([file, name]) => file === "helpers.spec.ts" && name === title), title)
  assert.ok(smoke.some(([file, title]) => file === "smoke.spec.ts" &&
    title === "opens the isolated local infrastructure response without browser errors"))
  assert.ok(health.some(([, title]) => title === "ClickMenu development health route responds successfully"))
  assert.ok(checkout.some(([file, title]) => file === "checkout-recovery.spec.mjs" &&
    title === "opens checkout from the registered table menu and submits the selected dish"))
})
