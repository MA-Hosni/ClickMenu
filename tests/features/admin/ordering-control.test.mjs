import { test } from "node:test"
import assert from "node:assert/strict"
import { createRequire } from "node:module"

const { preference, approval, createOrderingControl } = createRequire(import.meta.url)(
  "../../../features/admin/ordering-control.ts",
)
const active = { savedEnabled: true, effectiveEnabled: true, revision: "4" }
const paused = { ...active, revision: "5", savedEnabled: false, effectiveEnabled: false }
const prices = { revision: 7, reviewedRevision: 7, reviewedAt: 1000 }

test("ordering requires coherent server flags and an exact decimal revision", () => {
  for (const revision of [null, "", 5, "04", "9007199254740992"])
    assert.throws(() => preference({ ...active, revision }))
  assert.throws(() => preference({ ...active, effectiveEnabled: false }))
  assert.throws(() => preference({ ...paused, revision: null }))
  assert.throws(() => preference({ ...active, revision: "0" }))
  assert.equal(preference({ ...paused, revision: "0" }).revision, "0")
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

const limited = (seconds) => Response.json({}, { status: 429, headers: { "Retry-After": String(seconds) } })
const flush = () => new Promise((resolve) => setImmediate(resolve))

function lifecycle(t) {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 10000 })
  const model = createOrderingControl(() => crypto.randomUUID())
  const listen = () => model.subscribe(() => {})
  const calls = { ordering: [], review: [], posts: [] }
  const api = {
    ordering: () => Response.json(active),
    review: () => Response.json(prices),
    post: () => limited(2),
  }
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (options.method === "POST") {
      calls.posts.push({ key: options.headers["Idempotency-Key"], body: options.body })
      return api.post()
    }
    const path = url.endsWith("/review") ? "review" : "ordering"
    calls[path].push(Date.now() - 10000)
    return api[path]()
  })
  function check(times, posts) {
    assert.deepEqual(calls.ordering, times)
    assert.deepEqual(calls.review, times)
    assert.equal(calls.posts.length, posts)
  }
  async function tick(ms) {
    t.mock.timers.tick(ms)
    await flush()
  }
  t.after(() => model.clear())
  return { model, listen, api, check, tick, calls }
}

for (const status of [400, 429]) {
  test(`E4-R1 remounted during POST ${status} reconciles once without monitoring`, async (t) => {
    const { model, listen, api, check, tick } = lifecycle(t)
    const leave = listen()
    await model.refresh()
    const response = Promise.withResolvers()
    api.post = () => response.promise
    const write = model.submit(model.intent())
    leave()
    listen()
    await Promise.all([model.refresh(), model.refresh()])
    check([0], 1)
    response.resolve(status === 400 ? Response.json({}, { status }) : limited(2))
    await write
    if (status === 429) {
      assert.equal(model.snapshot().blocked, true)
      await tick(1999)
      check([0], 1)
      await tick(1)
    } else assert.equal(model.snapshot().feedback, "failed")
    check([0, status === 400 ? 0 : 2000], 1)
    assert.equal(model.snapshot().loaded, true)
    assert.deepEqual(model.snapshot().preference, active)
    assert.equal(model.snapshot().prices.approved, true)
    assert.equal(model.snapshot().retry, undefined)
    assert.ok(model.intent())
  })
}

for (const source of ["POST", "ordering", "review"]) {
  test(`E4-R2 remount inside ${source} cooldown coalesces reads`, async (t) => {
    const { model, listen, api, check, tick } = lifecycle(t)
    const leave = listen()
    const posts = source === "POST" ? 1 : 0
    if (!posts) api[source] = () => limited(2)
    await model.refresh()
    if (posts) await model.submit(model.intent())
    leave()
    await tick(500)
    listen()
    api.ordering = () => Response.json(paused)
    api.review = () => Response.json(prices)
    await Promise.all([model.refresh(), model.refresh(), model.refresh()])
    await tick(1499)
    check([0], posts)
    assert.equal(model.intent(), undefined)
    await tick(1)
    check([0, 2000], posts)
    assert.deepEqual(model.snapshot().preference, paused)
    assert.equal(model.snapshot().prices.approved, true)
    assert.equal(model.intent().expectedRevision, "5")
    assert.notEqual(model.snapshot().feedback, "confirmed")
  })
}

test("a throttled explicit retry keeps its key through failed and manual reconciliation", async (t) => {
  const { model, listen, api, check, tick, calls } = lifecycle(t)
  listen()
  await model.refresh()
  const original = model.intent()
  api.post = () => Promise.reject(new Error("offline"))
  await model.submit(original)
  api.post = () => limited(2)
  await model.submit(model.intent())
  assert.equal(model.snapshot().retry, original)
  api.ordering = () => Response.json({}, { status: 503 })
  await tick(2000)
  check([0, 0, 2000], 2)
  assert.equal(model.snapshot().loaded, true)
  assert.equal(model.snapshot().preference, undefined)
  assert.equal(model.snapshot().feedback, "uncertain")
  api.ordering = () => Response.json(active)
  await model.refresh()
  assert.equal(model.intent(), original)
  api.post = () => Response.json({ status: 200, resourceId: "1", revision: "5" })
  api.ordering = () => Response.json(paused)
  await model.submit(model.intent())
  check([0, 0, 2000, 2000, 2000], 3)
  for (const post of calls.posts)
    assert.deepEqual(post, {
      key: original.key,
      body: JSON.stringify({ enabled: false, expectedRevision: "4" }),
    })
  assert.equal(model.snapshot().feedback, "confirmed")
})

test("parallel GETs honor the later deadline and stop after a second throttle", async (t) => {
  const { model, listen, api, check, tick } = lifecycle(t)
  listen()
  const slow = Promise.withResolvers()
  api.ordering = () => limited(2)
  api.review = () => slow.promise
  const read = model.refresh()
  await tick(0)
  await tick(500)
  slow.resolve(limited(3))
  await read
  await tick(2999)
  assert.equal(model.snapshot().blocked, true)
  check([0], 0)
  api.review = () => Response.json(prices)
  await tick(1)
  check([0, 3500], 0)
  await tick(5000)
  check([0, 3500], 0)
  assert.equal(model.snapshot().blocked, false)
})

test("cooldown expiring during the other GET waits for it and coalesces the trailing read", async (t) => {
  const { model, listen, api, check, tick } = lifecycle(t)
  listen()
  const slow = Promise.withResolvers()
  api.ordering = () => limited(2)
  api.review = () => slow.promise
  const read = model.refresh()
  await tick(0)
  await tick(2000)
  await model.refresh()
  check([0], 0)
  api.ordering = () => Response.json(paused)
  api.review = () => Response.json(prices)
  slow.resolve(Response.json(prices))
  await read
  check([0, 2000], 0)
  assert.deepEqual(model.snapshot().preference, paused)
})

for (const clear of [false, true]) {
  test(`deferred read cancelled on ${clear ? "logout" : "unmount"}`, async (t) => {
    const { model, listen, check, tick } = lifecycle(t)
    const leave = listen()
    await model.refresh()
    await model.submit(model.intent())
    await model.refresh()
    if (clear) model.clear()
    else leave()
    await tick(5000)
    check([0], 1)
    assert.equal(model.snapshot().preference, undefined)
  })
}

test("clear discards a pending write and queued mount read", async (t) => {
  const { model, listen, api, check, tick } = lifecycle(t)
  listen()
  await model.refresh()
  const response = Promise.withResolvers()
  api.post = () => response.promise
  const write = model.submit(model.intent())
  await model.refresh()
  model.clear()
  response.resolve(limited(2))
  await write
  await tick(3000)
  check([0], 1)
  assert.equal(model.snapshot().blocked, false)
  assert.equal(model.snapshot().feedback, undefined)
})

test("an unconfigured restaurant can enable orders from the dashboard", async t => {
  let enabled = false
  const model = fixture(t, ({ method, body }) => {
    if (method === "POST") {
      assert.deepEqual(JSON.parse(body), { enabled: true, expectedRevision: "0" })
      enabled = true
      return Response.json({ status: 200, resourceId: "1", revision: "1" })
    }
    return Response.json(enabled ? { ...active, revision: "1" } : { ...paused, revision: "0" })
  })
  await model.refresh()
  await model.submit(model.intent())
  assert.equal(model.snapshot().feedback, "confirmed")
  assert.equal(model.snapshot().preference.effectiveEnabled, true)
})
