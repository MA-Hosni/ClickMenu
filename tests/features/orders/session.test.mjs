import assert from "node:assert/strict"
import { createRequire } from "node:module"
import { it } from "node:test"
import "../../support/register-types.mjs"

const { checkedMillimes, canProcess } = createRequire(import.meta.url)("../../../features/orders/session.ts")

it("converts exact ledger totals only within the safe integer millime range", () => {
  assert.equal(checkedMillimes("0"), 0)
  assert.equal(checkedMillimes("9007199254740991"), Number.MAX_SAFE_INTEGER)
  for (const invalid of ["9007199254740992", "-1", "2.5", "1e3", ""])
    assert.throws(() => checkedMillimes(invalid), { status: 503 })
})

it("permits only complete staff transitions and requires a reason on every cancellation", () => {
  const path = {
    pending: ["confirmed", "rejected", "cancelled"],
    confirmed: ["preparing", "cancelled"],
    preparing: ["completed", "cancelled"],
    completed: ["cancelled"],
    rejected: [], cancelled: [],
  }
  for (const [from, allowed] of Object.entries(path)) {
    for (const target of [...Object.keys(path), "ready", "served", "confirm_and_prepare"])
      assert.equal(canProcess(from, target, "duplicate"), allowed.includes(target), from + " -> " + target)
    assert.equal(canProcess(from, "cancelled", " "), false)
    assert.equal(canProcess(from, "cancelled"), false)
  }
})
