import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import "../../support/register-types.mjs";

const require = createRequire(import.meta.url);
const { createAdminImageAuditHandler } = require("../../../features/catalog/images/admin-image-audit.ts");

test("anonymous image audit returns 401 before accessing records", async () => {
  const get = createAdminImageAuditHandler({
    getCurrentUser: async () => null,
    readImageAudit: async () => assert.fail("anonymous audit read"),
  });
  assert.equal((await get()).status, 401);
});

test("staff image audit returns capacity and lifecycle rows with a no-store response", async () => {
  const audit = {
    used: 2, limit: 300, recent: [
      { id: "a".repeat(32), status: "attached", createdAt: 100 },
      { id: "b".repeat(32), status: "delete_pending", createdAt: 50 },
    ],
  };
  const get = createAdminImageAuditHandler({
    getCurrentUser: async () => ({ name: "Admin" }),
    readImageAudit: async () => audit,
  });
  const response = await get();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), audit);
});
