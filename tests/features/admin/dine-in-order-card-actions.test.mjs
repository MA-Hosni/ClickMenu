import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import "../../support/register-types.mjs";

const requireTs = createRequire(import.meta.url);
const { getDineInOrderCardActions } = requireTs("../../../features/admin/dine-in-order-card-actions.ts");

describe("admin dine-in order card actions", () => {
  it("shows only the requested primary and Reject actions for each status", () => {
    assert.deepEqual(getDineInOrderCardActions("pending"), ["rejected"]);
    assert.deepEqual(getDineInOrderCardActions("confirmed"), ["preparing"]);
    assert.deepEqual(getDineInOrderCardActions("preparing"), ["completed"]);
    for (const status of ["completed", "rejected", "cancelled"])
      assert.deepEqual(getDineInOrderCardActions(status), []);
  });
});
