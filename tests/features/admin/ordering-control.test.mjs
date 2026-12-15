import { test } from "node:test"
import assert from "node:assert/strict"
import { createRequire } from "node:module"

const { preference, approval, createOrderingControl } = createRequire(import.meta.url)(
  "../../../features/admin/ordering-control.ts",
)
const active = { savedEnabled: true, deploymentEnabled: true, effectiveEnabled: true, revision: "4" }
const paused = { ...active, revision: "5", savedEnabled: false, effectiveEnabled: false }
const prices = { revision: 7, reviewedRevision: 7, reviewedAt: 1000 }

test("ordering requires coherent server flags and an exact decimal revision", () => {
  for (const revision of [null, "", 5, "04", "9007199254740992"])
    assert.throws(() => preference({ ...active, revision }))
  assert.throws(() => preference({ ...active, deploymentEnabled: false }))
  assert.equal(preference({ ...paused, revision: null }).revision, null)
  assert.equal(approval(prices).approved, true)
  for (const patch of [{ reviewedAt: null }, { reviewedRevision: 6 }, { revision: 0, reviewedRevision: 0 }])
    assert.equal(approval({ ...prices, ...patch }).approved, false)
  assert.throws(() => approval({}))
})

function fixture(t, send) {
  const model = createOrderingControl(() => crypto.randomUUID())
  const leave = model.subscribe(() => {})
  t.after(() => {
    leave()
    model.clear()
  })
  t.mock.method(globalThis, "fetch", async (url, options) =>
    url.endsWith("/review") ? Response.json(prices) : send(options),
  )
  return model
}
test("a delayed read and duplicate submit cannot supersede the acknowledged preference", async (t) => {
  let reads = 0,
    writes = 0
  const slow = Promise.withResolvers()
  const model = fixture(t, ({ method }) => {
    if (method === "POST") {
      writes++
      return Response.json({ status: 200, resourceId: "1", revision: "5" })
    }
    if (++reads === 2) return slow.promise
    return Response.json(reads === 1 ? active : paused)
  })
  await model.refresh()
  const old = model.refresh()
  const command = model.intent()
  await Promise.all([model.submit(command), model.submit(command)])
  slow.resolve(Response.json(active))
  await old
  assert.equal(writes, 1)
  assert.equal(model.snapshot().feedback, "confirmed")
  assert.deepEqual(model.snapshot().preference, paused)
})
test("an acknowledgement alone never proves current state when the follow-up read fails", async (t) => {
  let reads = 0
  const model = fixture(t, ({ method }) => {
    if (method === "POST") return Response.json({ status: 200, resourceId: "1", revision: "5" })
    return Response.json([active, {}, paused][reads++])
  })
  await model.refresh()
  await model.submit(model.intent())
  assert.equal(model.snapshot().preference, undefined)
  assert.equal(model.intent(), undefined)
  await model.refresh()
  assert.equal(model.snapshot().feedback, "confirmed")
})
test("unrecognized receipt remains uncertain and key conflict retires retry", async (t) => {
  let count = 0
  const model = fixture(t, ({ method }) =>
    method !== "POST"
      ? Response.json(active)
      : ++count === 1
        ? Response.json({})
        : Response.json({ error: "idempotency_conflict" }, { status: 409 }),
  )
  await model.refresh()
  const command = model.intent()
  await model.submit(command)
  assert.equal(model.snapshot().feedback, "uncertain")
  assert.deepEqual(model.intent(), command)
  await model.submit(model.intent())
  assert.equal(model.snapshot().feedback, "keyConflict")
  assert.notEqual(model.intent().key, command.key)
})
