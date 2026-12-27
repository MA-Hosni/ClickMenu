import "../support/register-types.mjs"
import { createRequire } from "node:module"
import test from "node:test"
import assert from "node:assert/strict"
const { range, checked } = createRequire(import.meta.url)(
  "../../features/admin/operations/report-range.ts"
)
const dates = (p, today = "2024-03-01") => range(new URLSearchParams(p), today)
test("restaurant civil periods, leap month and year rollover", () => {
  assert.deepEqual(dates("period=lastMonth"), ["2024-02-01", "2024-02-29"])
  assert.deepEqual(dates("period=week", "2025-01-01"), ["2024-12-26", "2025-01-01"])
  assert.deepEqual(dates("period=yesterday"), ["2024-02-29", "2024-02-29"])
  assert.deepEqual(dates("period=custom&from=2024-02-29&to=2024-03-01"), [
    "2024-02-29",
    "2024-03-01",
  ])
  for (const p of [
    "period=custom&from=2024-02-30&to=2024-03-01",
    "period=today&period=all",
    "period=all&from=x",
    "period=x",
    "period=custom&from=2024-02-29&to=2024-02-28",
    "period=week&member=1",
  ])
    assert.throws(() => dates(p))
})
test("millime precision and unavailable denominators", () => {
  assert.doesNotThrow(() => checked({ sum: Number.MAX_SAFE_INTEGER, average: null }))
  assert.throws(() => checked({ rows: [{ sum: 2 ** 53 }] }))
})
