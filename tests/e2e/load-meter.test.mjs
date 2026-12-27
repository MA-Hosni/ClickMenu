import test from "node:test"
import assert from "node:assert/strict"
import { meter } from "./load-meter.mjs"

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
    await assert.rejects(setup.begin(), new RegExp(read + " " + status))
    const m = await start()
    m.end()
    m.record("POST /api/admin/settlement")(status)
    await assert.rejects(m.finish(), /Unexpected response/)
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
