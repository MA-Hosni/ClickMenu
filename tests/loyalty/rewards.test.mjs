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

const ts = createRequire(import.meta.url)
const { cartEvidence, menuEligibility } = ts("../../features/loyalty/quote.ts")
test("draft comparison ignores order but includes commercial evidence", () => {
  const lines = items.map((i) => ({
    ...i,
    options: [
      ["z", 200],
      ["a", 300],
    ],
  }))
  const key = cartEvidence(lines)
  assert.equal(key, cartEvidence(lines.map((i) => ({ ...i, options: [...i.options].reverse() })).reverse()))
  for (const change of [
    { product: "other" },
    { category: "other" },
    { id: "other options" },
    { quantity: 1 },
    { unit: 24001 },
    { extras: 5999 },
  ])
    assert.notEqual(key, cartEvidence([{ ...lines[0], ...change }, lines[1]]))
})
test("menu uses the one-unit eligibility threshold", () => {
  const dish = { id: "p", category: "c", price: 6800, available: true, options: [{ price: 3200 }] }
  for (const kind of ["choice", "category", "dish"]) {
    const rule = { kind, target: kind === "category" ? "c" : "p", value: null, min: 10000, extras: false }
    assert.equal(menuEligibility(dish, rule), "minimum")
    assert.equal(menuEligibility(dish, { ...rule, extras: true }), "conditional")
    for (const price of [10000, 10001]) assert.equal(menuEligibility({ ...dish, price }, rule), "eligible")
    assert.equal(menuEligibility({ ...dish, available: false }, rule), undefined)
  }
})
test("an expired grant cannot renew a still-live lease", async () => {
  const { reserve } = ts("../../features/loyalty/wallet.ts")
  const tx = {
    execute: async () => ({
      rows: [{ id: "x", token: "y", kind: "fixed", value: 10, min: 0, state: "expired" }],
    }),
  }
  await assert.rejects(
    reserve(
      tx,
      "m",
      "y",
      "x",
      {
        gross: 10,
        discount: 10,
        key: "",
        fingerprint: cartEvidence([
          {
            id: JSON.stringify(["p", []]),
            product: "p",
            category: "c",
            unit: 10,
            quantity: 1,
            extras: 0,
            options: [],
          },
        ]),
      },
      [{ productIdSnapshot: "p", optionSnapshots: [], quantity: 1, unitPriceMillimes: 10 }],
      { items: [{ id: "p", category: "c", price: 10 }] }
    ),
    { status: 409 }
  )
})
test("wallet limits are private and preserve retry timing", async (t) => {
  process.env.DATABASE_DRIVER = "postgres"
  process.env.DATABASE_URL = "postgres://127.0.0.1/test"
  delete process.env.DATABASE_URL_POOLED
  const limit = ts("../../lib/rate-limit.ts")
  const { ApiError } = ts("../../lib/api-error.ts")
  const { readWallet } = ts("../../features/loyalty/wallet-http.ts")
  const security = ts("../../features/members/security.ts")
  const store = ts("../../lib/rate-limit-store.ts")
  t.mock.method(ts("../../lib/client-ip.ts"), "clientIp", () => "127.0.0.1")
  t.mock.method(store, "postgresRateLimitStore", () => ({}))
  t.mock.method(security, "memberToken", () => "a".repeat(43))
  let error
  t.mock.method(limit, "enforceLimit", async () => {
    throw error
  })
  for (const [status, delay, expected] of [
    [429, 12, "12"],
    [429, 0.1, "1"],
    [429, undefined, "1"],
    [403, 10, null],
  ]) {
    error = new ApiError("private", status, delay)
    const res = await readWallet(
      new Request("https://example.invalid/api/club/wallet", {
        method: "POST",
        headers: { origin: "https://example.invalid" },
      })
    )
    assert.equal(res.status, status)
    assert.equal(res.headers.get("retry-after"), expected)
    assert.equal(res.headers.get("cache-control"), "private, no-store")
    assert.equal(await res.text(), "null")
  }
})

test("a capped dish discounts one base before its extras", () => {
  const { payableExtras } = ts("../../features/loyalty/quote.ts")
  const pair = [{ ...items[0], quantity: 2, unit: 1500, extras: 500 }]
  for (const kind of ["fixed","percent"]) {
    const bill = rewardQuote(pair,{kind,value:5000})
    assert.equal(bill.lines[0].selectedUnit,null)
    assert.equal(payableExtras(bill.lines[0],1000,2),1000)
  }
  const extras = [0, 150, 350].reduce((sum, price) => sum + price, 0)
  const variants = [...pair, {...pair[0],id:"variant",unit:1000+extras,extras}]
  const capped = rewardQuote(variants,{kind:"dish",target:"p",extras:true,max:1200},"variant")
  assert.deepEqual(capped.lines.map(line => payableExtras(line,1000,2)),[1000,800])
  for (const [kind,target] of [["dish","p"],["category","c"],["choice",null]]) {
    const award = {kind, target, extras:true, value:null}
    for (const [max, payable, net] of [[100,1000,2900],[500,1000,2500],[1000,1000,2000],
      [1001,999,1999],[1200,800,1800],[1500,500,1500],[2000,500,1500],[undefined,500,1500]]) {
      const bill = rewardQuote(pair,{...award,max},"a")
      assert.equal(bill.net,net)
      assert.equal(payableExtras(bill.lines[0],1000,2),payable)
    }
    assert.equal(payableExtras(rewardQuote(pair,{...award,extras:false},"a").lines[0],1000,2),1000)
    assert.equal(rewardQuote(pair,{...award,min:1501},"a"),null)
    for (const quantity of [1,3]) for (const extras of [0,1,500]) {
      const bill=rewardQuote([{...pair[0],quantity,unit:1000+extras,extras},items[1]],award,"a")
      assert.equal(payableExtras(bill.lines[0],1000,quantity),(quantity-1)*extras)
      assert.equal(bill.lines[1].discount,0)
    }
  }
})

test("wallet counts actual UTF-8 bytes independently of the declared length", async (t) => {
  const { readWallet } = ts("../../features/loyalty/wallet-http.ts")
  t.mock.method(ts("../../lib/client-ip.ts"),"clientIp",()=>"127.0.0.1")
  t.mock.method(ts("../../lib/rate-limit-store.ts"),"postgresRateLimitStore",()=>({}))
  t.mock.method(ts("../../lib/rate-limit.ts"),"enforceLimit",async()=>{})
  t.mock.method(ts("../../features/members/security.ts"),"memberToken",()=>"a".repeat(43))
  const limit = 128 * 1024
  for(const [size,declared,status] of [[limit-1,null,403],[limit,limit,403],[limit+1,null,413],
    [limit+1,1,413],[100,limit+1,413],[limit+1,0,413],[100,0,400]]) {
    const json = declared===0 ? "{" : JSON.stringify({name:"مقهى"})
    const body=json+" ".repeat(size-Buffer.byteLength(json))
    const response=await readWallet(new Request("https://example.invalid/api/club/wallet",{
      method:"POST",headers:{origin:"https://example.invalid","content-type":"application/json",
        ...(declared===null?{}:{"content-length":String(declared)})},body
    }))
    assert.equal(response.status,status)
    assert.equal(response.headers.get("cache-control"),"private, no-store")
  }
})
