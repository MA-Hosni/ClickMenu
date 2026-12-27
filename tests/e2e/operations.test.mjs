import assert from "node:assert/strict"
import test from "node:test"
import { distribution, validateRun } from "./operations.mjs"

test("nearest ranks keep first completion separate and do not mutate samples", () => {
  const ms = [999, ...Array.from({ length: 100 }, (_, i) => 100 - i)]
  assert.deepEqual(distribution(ms), {
    count: 101,
    first: 999,
    p50: 50,
    p90: 90,
    p95: 95,
    p99: 99,
    max: 100,
  })
  assert.equal(ms[1], 100)
  assert.equal(distribution([30]).p95, null)
})
test("short, serial, incomplete or slow workloads cannot pass", () => {
  const valid = {
    seconds: 900,
    customers: 80,
    staff: 5,
    tables: 30,
    overlap: 20,
    races: 10,
    endpoints: {
      "POST /api/dine-in/context 200": { p95: 499 },
      "POST /api/dine-in/orders 201": { count: 45, p95: 999 },
      "POST /api/admin/settlement 409": { count: 10 },
    },
  }
  validateRun(valid)
  for (const k of [
    "seconds",
    "customers",
    "staff",
    "tables",
    "overlap",
    "races",
  ])
    assert.throws(() => validateRun({ ...valid, [k]: valid[k] - 1 }))
  for (const [name, bad] of [
    ["POST /api/dine-in/context 200", { p95: 500 }],
    ["POST /api/dine-in/orders 201", { count: 45, p95: 1000 }],
    ["GET /api/admin/history 503", { count: 1 }],
    ["POST /api/admin/settlement 409", { count: 9 }],
  ])
    assert.throws(() =>
      validateRun({ ...valid, endpoints: { ...valid.endpoints, [name]: bad } })
    )
})
