import "../support/register-types.mjs"
import { createRequire } from "node:module"
import test from "node:test"
import assert from "node:assert/strict"
const load = createRequire(import.meta.url)
const { change, interval } = load("../../features/admin/operations/report-figures.ts")
const { formatTndPrice } = load("../../lib/money.ts")
const { range } = load("../../features/admin/operations/report-range.ts")
test("signed change uses integer millimes and keeps a real zero", () => {
  for (const [now, before, expected] of [
    [1013846, 23000, 990846],
    [301, 300, 1],
    [1, 0, 1],
    [0, 1, -1],
    [0, 0, 0],
    [3, 3, 0],
    [2, 5, -3],
    [Number.MAX_SAFE_INTEGER, 0, Number.MAX_SAFE_INTEGER],
    [1, null, null],
  ])
    assert.equal(change(now, before), expected)
  assert.throws(() => change(Number.MAX_SAFE_INTEGER, -1))
  assert.equal(formatTndPrice(change(0, 1)), "-0.001 TND")
})
test("bucket coverage uses inclusive civil dates, including partial weeks", () => {
  for (const [first, end, step] of [
    ["2024-02-28", "2024-03-02", 2],
    ["2024-03-30", "2024-04-02", 7],
    ["2024-10-26", "2024-10-28", 2],
    ["2024-12-28", "2025-01-06", 7],
    ["2024-01-01", "2024-01-01", 1],
    ["1900-01-01", "2026-01-01", 1535],
  ]) {
    let cursor = Date.parse(first)
    while (cursor <= Date.parse(end)) {
      const b = interval(new Date(cursor).toISOString().slice(0, 10), step, end)
      assert.equal(b.days, Math.min(step, 1 + (Date.parse(end) - cursor) / 86400000))
      assert.equal(Date.parse(b.end), cursor + (b.days - 1) * 86400000)
      cursor = Date.parse(b.end) + 86400000
    }
    assert.equal(cursor, Date.parse(end) + 86400000)
  }
})
test("delayed Today and Yesterday follow the response clock, pinned custom History stays fixed", () => {
  for (const [zone, instant, day, next] of [
    ["Africa/Tunis", "2026-12-31T23:00:00Z", "2026-12-31", "2027-01-01"],
    ["Europe/Paris", "2024-03-31T22:00:00Z", "2024-03-31", "2024-04-01"],
    ["Europe/Paris", "2024-10-27T23:00:00Z", "2024-10-27", "2024-10-28"],
  ]) {
    const date = (ms) => new Intl.DateTimeFormat("sv-SE", { timeZone: zone }).format(ms)
    for (const [created, read] of [
      [-2, -1],
      [-1, 1],
      [1, 2],
    ]) {
      const at = Date.parse(instant),
        sale = date(at + created),
        today = date(at + read)
      const total = (p) => (range(new URLSearchParams("period=" + p), today)[0] === sale ? 8200 : 0)
      assert.equal(today, read < 0 ? day : next)
      assert.equal(total("today"), created < 0 && read > 0 ? 0 : 8200)
      assert.equal(total("yesterday"), created < 0 && read > 0 ? 8200 : 0)
      assert.equal(total("custom&from=" + sale + "&to=" + sale), 8200)
    }
  }
})
