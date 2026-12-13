import assert from "node:assert/strict";
import test from "node:test";
import { dynamic, GET } from "../../app/api/health/live/route.ts";

test("liveness is request-time, uncached and exposes no infrastructure details", async () => {
  assert.equal(dynamic, "force-dynamic");
  const response = GET();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), { success: true });
});
