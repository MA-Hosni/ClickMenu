import assert from "node:assert/strict"
import test from "node:test"
import { distribution, validateRun, seedMembers } from "./operations.mjs"

test("directory fixtures can seed identities without issuing browser sessions", async () => {
  const writes = []
  await seedMembers({ query: async (sql) => writes.push(sql) })
  assert.equal(writes.filter(sql => sql.includes("into members(")).length, 10)
  assert.ok(!writes.some(sql => sql.includes("member_sessions")))
})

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
      "POST /api/dine-in/context 200": { count: 21, p95: 499 },
      "POST /api/dine-in/orders 201": { count: 45, p95: 999 },
      "GET /api/catalog/name 200": { count: 10, p95: 499 },
      "GET /api/dine-in/tracking 200": { count: 21, p95: 499 },
      "GET /api/me 200": { count: 21, p95: 499 },
      "GET /api/admin/dine-in/orders 200": { count: 21, p95: 499 },
      "GET /api/admin/dine-in/orders/summary 200": { count: 21, p95: 499 },
      "POST /api/admin/operations 200": { count: 107, p95: 499 },
      "GET /api/club/session 200": { count: 8, p95: 499 },
      "GET /api/admin/settlement 200": { count: 32, p95: 499 },
      "POST /api/admin/settlement 200": { count: 20, p95: 499 },
      "POST /api/admin/settlement/member 200": { count: 4, p95: 499 },
      "POST /api/club/wallet 200": { count: 12, p95: 499 },
      "GET /api/admin/club/analytics 200": { count: 2, p95: 499 },
      "GET /api/admin/catalog 200": { count: 2, p95: 499 },
      "POST /api/dine-in/session 200": { count: 10, p95: 499 },
      "POST /api/admin/settlement 409": { count: 10, p95: 499 },
    },
  }
  assert.ok(validateRun(valid).includes("GET /api/admin/catalog 200"))
  for (const name of Object.keys(valid.endpoints)) {
    const endpoints = { ...valid.endpoints }
    delete endpoints[name]
    assert.throws(() => validateRun({ ...valid, endpoints }))
    endpoints[name] = { count: 1, p95: null }
    assert.throws(() => validateRun({ ...valid, endpoints }))
  }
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
    ["POST /api/dine-in/context 200", { count: 21, p95: 500 }],
    ["POST /api/dine-in/orders 201", { count: 45, p95: 1000 }],
    ["POST /api/admin/settlement 200", { count: 21, p95: 1 }],
    ["GET /api/me aborted", { count: 1 }],
    ["POST /api/dine-in/orders 409", { count: 10 }],
    ["GET /api/admin/history 503", { count: 1 }],
    ["POST /api/admin/settlement 409", { count: 9 }],
  ])
    assert.throws(() =>
      validateRun({ ...valid, endpoints: { ...valid.endpoints, [name]: bad } })
    )
})
