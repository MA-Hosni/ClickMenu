import { test } from "node:test"
import assert from "node:assert/strict"
import { createRequire } from "node:module"

const { adminEntry, workspace } = createRequire(import.meta.url)("../../../features/admin/navigation.ts")

test("administration opens Tables", () => {
  assert.equal(adminEntry, "/admin/tables")
})

test("categories belong to Menu and each primary route selects itself", () => {
  assert.equal(workspace("categories"), "menu")
  for (const route of ["tables", "orders", "menu", "history", "restaurant"]) {
    assert.equal(workspace(route), route)
  }
})
