import "tsx/cjs"
import { test } from "node:test"
import assert from "node:assert/strict"
import { createRequire } from "node:module"

const { adminEntry, workspace } = createRequire(import.meta.url)("../../../features/admin/navigation.ts")

test("administration opens Tables", () => {
  assert.equal(adminEntry, "/admin/tables")
})

test("categories belong to Menu and each primary route selects itself", () => {
  assert.equal(workspace("categories"), "menu")
  for (const route of ["tables", "orders", "menu", "history", "club", "restaurant"]) {
    assert.equal(workspace(route), route)
  }
})

test("membership accepts only the configured public origin and fixes the destination", () => {
  const { membershipUrl } = createRequire(import.meta.url)("../../../features/admin/membership-url.ts")
  for (const input of ["", " ", "broken", "http://example.org", "https://a:b@example.org", "javascript:alert(1)"])
    assert.equal(membershipUrl(input), null)
  for (const suffix of ["", "/", "/nested//?table=1#join"])
    assert.equal(membershipUrl(" https://EXAMPLE.org:443" + suffix + " "), "https://example.org/club")
  assert.equal(membershipUrl("http://localhost:3000"), "http://localhost:3000/club")
})
