import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import "../../support/register-types.mjs";

const requireTs = createRequire(import.meta.url);
const { createImageCleanupHandler } = requireTs("../../../features/catalog/images/image-cleanup-handler.ts");

test("image cleanup accepts a valid cron bearer secret and returns counts only", async () => {
  let calls = 0;
  let authCalls = 0;
  const get = createImageCleanupHandler({
    async getCurrentUser() { authCalls += 1; return null; },
    secret: () => "test-secret-with-at-least-32-characters",
    environment: () => "production",
    async cleanup() { calls += 1; return { selected: 4, deleted: 3, failed: 1, retained: 0 }; },
  });
  const response = await get(new Request("https://example.test/api/admin/images/cleanup", {
    headers: { authorization: "Bearer test-secret-with-at-least-32-characters" },
  }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { selected: 4, deleted: 3, failed: 1, retained: 0 });
  assert.equal(calls, 1);
  assert.equal(authCalls, 0);
});

test("image cleanup requires same-origin POST for an administrator session", async () => {
  const get = createImageCleanupHandler({
    async getCurrentUser() { return { name: "Admin" }; },
    secret: () => undefined,
    async cleanup() { return { selected: 0, deleted: 0, failed: 0, retained: 0 }; },
  });
  const url = "https://example.test/api/admin/images/cleanup";
  assert.equal((await get(new Request(url, { headers: { cookie: "session=present" } }))).status, 404);
  assert.equal((await get(new Request(url, { method: "POST", headers: { origin: "https://example.test" } }))).status, 200);
  assert.equal((await get(new Request(url, { method: "POST", headers: { origin: "https://elsewhere.test" } }))).status, 403);
});

test("image cleanup rejects missing or wrong cron secrets without running cleanup", async () => {
  let calls = 0;
  const get = createImageCleanupHandler({
    async getCurrentUser() { return null; },
    secret: () => "expected-secret-value-long-enough-for-test",
    async cleanup() { calls += 1; return { selected: 0, deleted: 0, failed: 0, retained: 0 }; },
  });
  for (const authorization of [undefined, "Bearer wrong-secret-value-long-enough-for-test"]) {
    const response = await get(new Request("https://example.test/api/admin/images/cleanup", { headers: authorization ? { authorization } : {} }));
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: "Not found." });
  }
  assert.equal(calls, 0);
});

test("shared Preview rejects a scheduled GET even with the configured bearer", async () => {
  const get = createImageCleanupHandler({
    environment: () => "preview",
    secret: () => "synthetic-preview-secret",
    async getCurrentUser() { return { name: "Admin" }; },
    async cleanup() { assert.fail("Preview GET reached cleanup"); },
  });
  const response = await get(new Request("https://example.test/api/admin/images/cleanup", {
    headers: { authorization: "Bearer synthetic-preview-secret" },
  }));
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: "Not found." });
});
