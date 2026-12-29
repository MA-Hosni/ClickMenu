import test from "node:test"
import assert from "node:assert/strict"
import { benefits } from "../../features/storefront/i18n/benefits.ts"
import { formatMinorUnits, formatTndPrice, formatMajorUnitsInput } from "../../lib/money.ts"

test("public invitation and stamp headlines follow published terms", () => {
  const b = benefits.en
  assert.equal(b.intro, "Free to join. Earn points on every order and unlock great rewards, for life.")
  assert.equal(b.bonus, "Free · 250 points when you join")
  assert.equal(b.collect(10, null), "Collect 10 stamps to your free meal")
  assert.equal(b.collect(5, b.fixed("10")), "Collect 5 stamps to unlock a 10 TND voucher")
  assert.equal(b.collect(8, b.percent("15")), "Collect 8 stamps to unlock a 15% discount")
  assert.equal(b.collect(1, b.choice), "Collect 1 stamp to unlock a free dish of your choice")
  assert.equal(b.support("Platinum"), "Your Platinum benefits")
  assert.match(b.lead, /payment reversal can lower it/)
})

test("whole dinars and exact millimes across locales", () => {
  for (const lang of ["en", "fr", "ar"]) {
    const separator = lang === "en" ? "." : ","
    for (const [amount, expected] of [
      [0, "0"],
      [1000, "1"],
      [-10000, "-10"],
      [500000, "500"],
      [1, "0.001"],
      [10, "0.010"],
      [100, "0.100"],
      [500, "0.500"],
      [-1, "-0.001"],
      [1001, "1.001"],
      [1500, "1.500"],
      [10500, "10.500"],
      [-23200, "-23.200"],
    ]) {
      const display = expected.replace(".", separator)
      assert.equal(formatMinorUnits(amount, lang), display)
      assert.equal(formatTndPrice(amount, lang), display + " TND")
    }
  }
  assert.equal(formatMajorUnitsInput(10500), "10.500")
})
