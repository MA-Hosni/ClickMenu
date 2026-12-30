import test from "node:test"
import assert from "node:assert/strict"
import { createRequire } from "node:module"
import "../support/register-types.mjs"
const { publishedCopy } = createRequire(import.meta.url)("../../features/storefront/i18n/benefits.ts")
import { formatMinorUnits, formatTndPrice, formatMajorUnitsInput } from "../../lib/money.ts"

test("public invitation and stamp headlines follow published terms", () => {
  const b = publishedCopy("en", { welcome: 250, rate: 5, steps: [] })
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

test("localised published offers suppress disabled benefits and describe arbitrary milestones", () => {
  for (const l of ["en", "fr", "ar"]) {
    for (const size of [0, 1, 2, 3, 5, 10]) {
      const steps = Array.from({ length: size }, (_, i) => ({
        threshold: 10 + i,
        value: 7500,
        days: 17,
        kind: "fixed",
        name: { [l]: "Sample" },
      }))
      const b = publishedCopy(l, { welcome: 300, rate: 17, steps })
      assert.equal(b.steps.length, size)
      assert.match(b.bonus, /300/)
      assert.match(b.earn, /17/)
      assert.doesNotMatch(b.closing, /250/)
    }
    const off = publishedCopy(l, null)
    assert.equal(off.bonus, off.free)
    assert.equal(off.steps.length, 0)
    assert.doesNotMatch(JSON.stringify(off.faq), /250|500|0.200/)
  }
})

test("capped prizes describe savings and localized percentages", () => {
  for (const [l, decimal] of [["en","12.5%"],["fr","12,5 %"],["ar","12.5%"]]) {
    const prize = (kind, value = null, maximum = 5000) => publishedCopy(l, {welcome:250,rate:5,
      steps:[{kind,value,maximum,name:{[l]:"Gift"},item:{[l]:"Tiramisu"},threshold:500,days:30}]
    }).steps[0].prize
    for(const kind of ["choice","dish","category","percent","fixed"]){
      const description = prize(kind,kind==="percent"?1250:kind==="fixed"?15000:null)
      assert.match(description,/5 TND|5 دنانير/)
      assert.doesNotMatch(description,/free|offert|مجان|15 TND/)
      if(kind==="dish" || kind==="category")assert.match(description,/Tiramisu/)
    }
    assert.ok(prize("percent",1250).includes(decimal))
    for(const [bps,n] of [[10000,"100"],[1255,l==="fr"?"12,55":"12.55"],[1500,"15"]])
      assert.ok(prize("percent",bps,0).includes(n+(l==="fr"?" %":"%")))
  }
})

test("the default stamp minimum is plain language while custom minimums retain millimes", () => {
  const fr = publishedCopy("fr",null)
  assert.match(fr.rule("",1),/addition admissible positive/)
  assert.match(fr.rule(formatMinorUnits(1,"fr"),1),/0,001 TND/)
  assert.match(fr.rule(formatMinorUnits(15001,"fr"),2),/15,001 TND/)
})
