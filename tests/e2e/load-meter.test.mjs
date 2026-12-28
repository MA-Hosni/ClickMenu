import test from "node:test"
import assert from "node:assert/strict"
import { meter, validateRecovery } from "./load-meter.mjs"

const read = "GET /api/me"
const start = async () => {
  const m = meter()
  m.record(read)(200)
  await m.begin()
  return m
}
for (const status of [500, 503, 409, "aborted"]) {
  test("reject setup and final reconciliation " + status, async () => {
    const setup = meter()
    setup.record(read)(status)
    await assert.rejects(setup.begin(), {
      message: "Unexpected response " + read + " " + status,
    })
    const m = await start()
    m.end()
    m.record("POST /api/admin/settlement")(status)
    await assert.rejects(m.finish(), {
      message: "Unexpected response POST /api/admin/settlement " + status,
    })
  })
}
test("setup and measured ownership, peaks, overlap, race counts and late failures", async () => {
  const m = meter()
  const setup = m.record(read)
  const pending = m.begin()
  setup(200)
  assert.equal((await pending).completed, 1)
  const orders = Array.from({ length: 20 }, () =>
    m.record("POST /api/dine-in/orders")
  )
  for (const done of orders) done(201)
  const pay = () => m.record("POST /api/admin/settlement")
  const a = pay(),
    b = pay()
  a(200)
  b(409)
  const late = m.record(read)
  m.end()
  m.record(read)(200)
  const result = m.finish()
  late(500)
  const r = await result
  assert.equal(r.races, 1)
  assert.equal(r.overlap, 20)
  assert.equal(r.peak, 20)
  assert.equal(r.endpoints[read + " 200"], undefined)
  assert.equal(r.endpoints[read + " 500"].count, 1)
  assert.equal(r.active, 0)
  assert.equal(r.completed, 23)
  assert.equal(r.drain.completed, 1)
  assert.equal(r.setup.completed, 1)
  assert.throws(() => late(200))
})
test("persistent traffic has a deadline", async () => {
  const m = meter(10)
  const finish = m.record(read)
  await assert.rejects(m.begin(), /deadline/)
  finish(200)
  await m.begin()
  m.record(read)
  m.end()
  await assert.rejects(m.finish(), /deadline/)
})

test("late setup failure retains its original phase", async () => {
  const m = meter()
  const finish = m.record(read)
  const beginning = m.begin()
  finish(503)
  await assert.rejects(beginning, {
    message: "Unexpected response GET /api/me 503",
  })
})
test("recovery admits only the designated outage, conflict and observed browser cancellations", async () => {
  const m = await start()
  const order = "POST /api/dine-in/orders"
  for (let i = 0; i < 11; i++) m.record(order)(201)
  m.record(order)(200)
  m.record(order + " [changed]")(409)
  m.record("POST /api/dine-in/context [outage]")(503)
  m.record("GET /api/admin/tables/overview")(200)
  m.record("GET /api/admin/tables/overview")("aborted")
  m.end()
  const { endpoints } = await m.finish()
  validateRecovery(endpoints, 1)
  assert.throws(() => validateRecovery(endpoints, 0))
  for (const key of [
    "POST /api/dine-in/context 503",
    order + " 409",
    read + " 500",
    read + " aborted",
    "POST /api/dine-in/context [outage] 500",
  ]) {
    assert.throws(
      () => validateRecovery({ ...endpoints, [key]: { count: 1 } }, 1),
      { message: "Unexpected response " + key }
    )
  }
  assert.throws(() =>
    validateRecovery({ ...endpoints, [order + " 201"]: { count: 12 } }, 1)
  )
})
