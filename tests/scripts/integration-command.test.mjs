import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const packageJson = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8"));

test("dine-in integration command preloads the test-only server-only shim", () => {
  assert.equal(
    packageJson.scripts["test:integration:dine-in-orders"],
    "node --import ./tests/support/next-server-only.mjs tests/integration/dine-in-orders-postgres.mjs",
  );
});
