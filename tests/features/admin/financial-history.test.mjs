import { test } from "node:test"
import assert from "node:assert/strict"
import { createRequire } from "node:module"

const { historyQuery, today, tunisDay, nextDayDelay, appendHistory, receiptPage } = createRequire(
  import.meta.url,
)("../../../features/admin/financial-history.ts")

test("relative queries defer to the server and inclusive custom dates stay calendar strings", () => {
  assert.equal(historyQuery(today), "period=today")
  assert.equal(historyQuery({ ...today, period: "yesterday" }), "period=yesterday")
  const custom = { ...today, period: "custom", from: "2024-02-29", to: "2024-02-29" }
  assert.equal(historyQuery(custom), "from=2024-02-29&to=2024-02-29")
  for (const from of ["", "2024-02-30", "2023-02-29", "2024-03-01", "2024-1-01"]) {
    assert.equal(historyQuery({ ...custom, from }), null)
  }
})

test("Tunis day rollover covers leap, month and year changes", () => {
  for (const [day, next] of [
    ["2024-02-28", "2024-02-29"],
    ["2024-02-29", "2024-03-01"],
    ["2026-12-31", "2027-01-01"],
  ]) {
    const at = Date.parse(day + "T23:00Z")
    assert.equal(tunisDay(at - 1), day)
    assert.equal(tunisDay(at), next)
    const delay = nextDayDelay(at - 12000)
    assert.ok(delay >= 12000 && delay <= 13000)
  }
})

test("History refreshes at the configured local midnight", () => {
  const at = Date.parse("2027-01-01T04:59:48Z")
  const delay = nextDayDelay(at,"America/New_York")
  assert.ok(delay >= 12000 && delay <= 13000)
})

const row = {
  visitId: "z",
  tableId: "a",
  label: "Patio",
  closedAt: 123,
  finalAmount: 5000,
  collected: 0,
  outstanding: 0,
  outcome: "paid",
  method: "cash",
  paidAt: 123,
}
const page = { sessions: [row], from: "2026-12-01", to: "2026-12-15", nextCursor: "opaque" }

test("preserve server order, net collection and ID uniqueness, reject unrelated pages and missing money", () => {
  const second = { ...page, sessions: [row, { ...row, visitId: "a" }], nextCursor: null }
  const data = appendHistory(second, appendHistory(page))
  assert.deepEqual(
    data.sessions.map((s) => s.visitId),
    ["z", "a"],
  )
  assert.equal(data.sessions[0].collected, 0)
  assert.throws(() => appendHistory({ ...second, from: "2026-12-02" }, page))
  assert.throws(() => appendHistory(page, page))
  for (const collected of [null, undefined, "0", -1, 0.5, 2 ** 53]) {
    assert.throws(() => appendHistory({ ...page, sessions: [{ ...row, collected }] }))
  }
})

test("a receipt must match its visit and page with complete snapshots", () => {
  const item = { name: "Tea", quantity: 2, unit: 2500, total: 5000, options: [] }
  const round = { number: 1, status: "completed", time: 100, total: 5000, items: [item] }
  const detail = { ...row, reason: null, rounds: [round], count: 1, page: 0 }
  assert.equal(receiptPage(detail, "z", 0), detail)
  assert.throws(() => receiptPage(detail, "a", 0))
  assert.throws(() => receiptPage(detail, "z", 1))
  assert.throws(() => receiptPage({ ...detail, count: 2 }, "z", 0))
  assert.throws(() =>
    receiptPage({ ...detail, rounds: [{ ...round, items: [{ ...item, unit: null }] }] }, "z", 0),
  )
})
