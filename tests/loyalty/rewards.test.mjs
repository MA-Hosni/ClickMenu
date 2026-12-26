import assert from "node:assert/strict"
import { test } from "node:test"
import { createRequire } from "node:module"
import "../support/register-types.mjs"

const { rewardQuote } = createRequire(import.meta.url)("../../features/loyalty/quote.ts")
const items = [
  { id: "a", product: "p", category: "c", unit: 24000, extras: 6000, quantity: 3 },
  { id: "b", product: "p", category: "c", unit: 18500, extras: 500, quantity: 1 },
]
for (const origin of ["stamp", "birthday", "manual", "campaign"])
  for (const [kind, value, target, expected] of [
    ["fixed", 100000, null, 90500],
    ["percent", 1500, null, 13575],
    ["dish", null, "p", 18000],
    ["category", null, "c", 18000],
    ["choice", null, null, 18000],
  ]) {
    test(origin + " " + kind, () => {
      const reward = { origin, kind, value, target, extras: false }
      const dish = value === null
      const result = rewardQuote(items, reward, dish ? "a" : undefined)
      assert.equal(result.discount, expected)
      assert.equal(result.lines[1].discount, dish ? 0 : kind === "fixed" ? 18500 : 2775)
      if (dish) {
        assert.equal(rewardQuote(items, { ...reward, extras: true }, "a").discount, 24000)
        assert.equal(rewardQuote(items, reward), null)
        if (target) assert.equal(rewardQuote(items, { ...reward, target: "gone" }, "a"), null)
      }
      assert.equal(rewardQuote(items, { ...reward, min: 100000 }, dish ? "a" : undefined), null)
    })
  }
test("zero effect never spends a grant", () => {
  assert.equal(
    rewardQuote([{ ...items[0], unit: 1, extras: 0, quantity: 1 }], { kind: "percent", value: 1 }),
    null
  )
})
