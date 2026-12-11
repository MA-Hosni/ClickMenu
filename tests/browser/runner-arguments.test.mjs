import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { createPlaywrightInvocation } from "./runner-arguments.mjs";

test("Playwright execution uses the checked-in spec and isolated working directory", () => {
  const workspace = path.join(path.parse(process.cwd()).root, "isolated-checkout-workspace");
  const root = path.resolve("test-source");
  const invocation = createPlaywrightInvocation(workspace, root);
  assert.equal(invocation.cwd, path.resolve(workspace));
  assert.deepEqual(invocation.args, [
    "test",
    `--config=${path.join(root, "tests", "browser", "playwright.config.mjs")}`,
  ]);
});
