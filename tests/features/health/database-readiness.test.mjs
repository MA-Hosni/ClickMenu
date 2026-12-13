import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import "../../support/register-types.mjs";

const { databaseReadiness } = createRequire(import.meta.url)("../../../features/health/database-readiness.ts");
const secret = "a".repeat(64);
const bearer = "Bearer " + secret;
function request(authorization) {
  return new Request("https://example.invalid/api/health/db", {
    headers: authorization ? { authorization } : {},
  });
}

async function check(response, status) {
  assert.equal(response.status, status);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), { success: status === 200 });
}

test("missing, malformed or wrong readiness credentials never call the database", async () => {
  let calls = 0;
  for (const [configured, input] of [
    [undefined, bearer], ["", bearer], ["weak", "Bearer weak"], [secret, null],
    [secret, secret], [secret, "Bearer " + "b".repeat(64)],
  ]) {
    await check(await databaseReadiness(request(input), configured, async () => { calls++; }), 404);
  }
  assert.equal(calls, 0);
});

test("authorized readiness reports success or a generic outage without details", async () => {
  await check(await databaseReadiness(request(bearer), secret, async () => {}), 200);
  await check(await databaseReadiness(request(bearer), secret, async () => {
    throw new Error("private connection details");
  }), 503);
});

test("the deadline aborts a stalled probe and returns unavailable", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let signal;
  const pending = databaseReadiness(request(bearer), secret, (current) => {
    signal = current;
    return new Promise(() => {});
  });
  t.mock.timers.tick(5_000);
  assert.equal(signal.aborted, true);
  await check(await pending, 503);
});
