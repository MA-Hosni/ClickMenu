import assert from "node:assert/strict"
import { createRequire } from "node:module"
import { test } from "node:test"
import "../support/register-types.mjs"

const { quote } = createRequire(import.meta.url)("../../features/loyalty/quote.ts")
const line = (id, unit, quantity = 1, extras = 0) => ({ id, unit, quantity, extras })
const bill = [line("a",7001,2,501),line("b",998),line("c",0)]

test("one unit, with or without extras, preserves original gross", () => {
  const dish = { kind:"dish", id:"a", unit:2, extras:false }
  const result = quote(bill,dish)
  assert.deepEqual([result.gross,result.eligible,result.lines[0].net,result.net],[15000,6500,7502,8500])
  assert.equal(quote(bill,{...dish,extras:true}).discount,7001)
  assert.throws(() => quote(bill,{...dish,unit:3}))
})
test("one floor, stable ties, zero lines and capped value", () => {
  const half = {kind:"percent",bps:5000}
  for (const items of [[line("b",1),line("a",1),line("c",1)], [line("c",1),line("a",1),line("b",1)]]) {
    assert.deepEqual(quote(items,half).lines.map(l=>l.discount),[0,1,0])
  }
  for (const benefit of [{kind:"percent",bps:10000},{kind:"fixed",value:20000}])
    assert.equal(quote(bill,benefit).net,0)
  assert.equal(quote(bill,{kind:"fixed",value:14999}).net,1)
  assert.equal(quote(bill,{...half,max:200}).net,14800)
  assert.equal(quote(bill,{...half,min:15001}).net,15000)
})
test("safe millimes including intermediate multiplication", () => {
  const max = Number.MAX_SAFE_INTEGER
  assert.equal(quote([line("a",max)],{kind:"percent",bps:9999}).discount,Number(BigInt(max)*9999n/10000n))
  for (const items of [[line("a",max,2)], [line("a",max),line("b",1)], [line("a",-1)], [line("a",1.2)]])
    assert.throws(() => quote(items))
})
