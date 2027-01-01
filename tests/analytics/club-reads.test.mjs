import test from "node:test"
import assert from "node:assert/strict"
import { createRequire } from "node:module"
import "tsx/cjs"
const { createClubReads } = createRequire(import.meta.url)("../../features/admin/club/reads.ts")
const { reportQuery, readOverview } = createRequire(import.meta.url)(
  "../../features/admin/club/overview-read.ts"
)
const tick = () => new Promise((resolve) => setImmediate(resolve))
const noop = () => {}
function setup(t) {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 1000 })
  const requests = []
  let expired = 0
  const store = createClubReads(
    (key, signal) => {
      const task = Promise.withResolvers()
      requests.push({
        key,
        signal,
        ...task,
        ok: (data, until = 1e7, rollover = 1e6) => task.resolve({ data, until, rollover }),
      })
      return task.promise
    },
    () => expired++
  )
  t.after(() => store.stop())
  return { store, requests, expired: () => expired, advance: (ms) => t.mock.timers.tick(ms) }
}
test("canonical report identity ignores ordering and default page, preserves range and campaign", () => {
  const a = "period=custom&from=2026-01-01&to=2026-01-02"
  assert.equal(reportQuery("to=2026-01-02&page=0&period=custom&from=2026-01-01"), a)
  assert.notEqual(reportQuery(a), reportQuery(a + "&page=1"))
  assert.notEqual(reportQuery(a), reportQuery(a.slice(0, -1) + "3"))
  assert.equal(
    new Set(
      ["today", "yesterday", "week", "month", "current", "lastMonth", "all"].map((p) =>
        reportQuery("period=" + p)
      )
    ).size,
    7
  )
  for (const q of [
    "period=today&page=",
    "period=week&period=week",
    "period=custom",
    "period=today&token=secret",
    "period=custom&from=2026-02-31&to=2026-04-01",
  ])
    assert.throws(() => reportQuery(q))
})
test("one pending request survives subscriber churn and refresh, last owner cancels", async (t) => {
  const { store: s, requests: r } = setup(t)
  const a = s.subscribe("x", noop),
    b = s.subscribe("x", () => {})
  s.refresh("x")
  a()
  await tick()
  assert.equal(r.length, 1)
  assert.ok(!r[0].signal.aborted)
  b()
  const last = s.subscribe("x", noop)
  await tick()
  assert.equal(r.length, 1)
  last()
  await tick()
  assert.ok(r[0].signal.aborted)
  r[0].ok("late")
  await tick()
  assert.equal(s.get("x").data, undefined)
})
test("fresh reuse, stale refresh, retained failure, retry and absolute retention", async (t) => {
  const { store: s, requests: r, advance } = setup(t)
  const leave = s.subscribe("x", noop)
  r[0].ok(1)
  await tick()
  leave()
  advance(29999)
  const off = s.subscribe("x", noop)
  assert.equal(r.length, 1)
  off()
  advance(1)
  s.subscribe("x", noop)
  assert.equal(r.length, 2)
  assert.equal(s.get("x").data, 1)
  r[1].reject(Error())
  await tick()
  assert.ok(s.get("x").failed)
  assert.equal(s.get("x").data, 1)
  s.refresh("x")
  r[2].ok(2)
  await tick()
  assert.equal(s.get("x").data, 2)
  s.refresh("x")
  r[3].reject(Error())
  await tick()
  advance(300000)
  assert.equal(s.get("x").data, undefined)
})
test("mutation detaches old success and coalesces replacement, inactive keys wait", async (t) => {
  const { store: s, requests: r } = setup(t)
  const leave = s.subscribe("a", noop)
  r[0].ok(1)
  await tick()
  leave()
  s.subscribe("b", noop)
  s.invalidate()
  s.invalidate()
  await tick()
  assert.equal(r.length, 3)
  assert.ok(r[1].signal.aborted)
  r[2].ok(3)
  r[1].ok(2)
  await tick()
  assert.equal(s.get("b").data, 3)
  s.subscribe("a", noop)
  assert.equal(r.length, 4)
})
test("expiry, revocation and obsolete authorization results cannot cross generations", async (t) => {
  const { store: s, requests: r, advance, expired } = setup(t)
  s.subscribe("a", noop)
  s.subscribe("b", noop)
  r[0].ok(1, 2000)
  await tick()
  advance(1000)
  assert.equal(expired(), 1)
  assert.ok(r[1].signal.aborted)
  r[1].ok(2)
  await tick()
  assert.equal(s.get("a").data, undefined)
  assert.equal(s.get("b").data, undefined)
})
test("suspend clears everything and rejects late unauthorized callbacks", async (t) => {
  const { store: s, requests: r, expired } = setup(t)
  s.subscribe("a", noop)
  s.pause()
  s.resume()
  r[0].resolve({ denied: true })
  r[1].ok(2)
  await tick()
  assert.equal(expired(), 0)
  assert.equal(s.get("a").data, 2)
  s.refresh("a")
  r[2].resolve({ denied: true })
  await tick()
  assert.equal(expired(), 1)
  assert.equal(s.get("a").data, undefined)
})
test("restaurant midnight purges old ranges, forces active reads only", async (t) => {
  const { store: s, requests: r, advance } = setup(t)
  s.subscribe("x", noop)
  r[0].ok(1, 1e7, 2000)
  await tick()
  advance(1000)
  assert.equal(s.get("x").data, undefined)
  assert.equal(r.length, 2)
})
test("LRU protects active entries and removes inactive snapshots and subscriptions", async (t) => {
  const { store: s, requests: r, advance } = setup(t)
  const off = s.subscribe("pinned", noop)
  r[0].ok(1)
  await tick()
  for (let i = 1; i <= 300; i++) {
    const leave = s.subscribe(String(i), noop)
    r[i].ok(i)
    await tick()
    leave()
  }
  assert.equal(s.get("pinned").data, 1)
  assert.equal(s.get("289").data, undefined)
  assert.equal(s.get("290").data, 290)
  off()
  await tick()
  assert.equal(s.size(), 12)
  advance(300000)
  assert.equal(s.size(), 0)
})
test("cooldown prevents early retry and timeout permits another attempt", async (t) => {
  const { store: s, requests: r, advance } = setup(t)
  s.subscribe("x", noop)
  r[0].resolve({ retry: 2 })
  await tick()
  s.refresh("x")
  assert.equal(r.length, 1)
  advance(2000)
  s.refresh("x")
  advance(18000)
  await tick()
  assert.ok(r[1].signal.aborted)
  assert.ok(s.get("x").failed)
  s.refresh("x")
  assert.equal(r.length, 3)
})
test("report transport rejects corruption, distinguishes forbidden intent from session loss", async (t) => {
  for (const status of [401, 403, 429, 500, 503, 200]) {
    t.mock.method(
      globalThis,
      "fetch",
      async () => new Response("{}", { status, headers: { "Retry-After": "3" } })
    )
    const result = readOverview("period=today", new AbortController().signal)
    if (status === 401) assert.deepEqual(await result, { denied: true })
    else if (status === 429) assert.deepEqual(await result, { retry: 3 })
    else if (status === 403) assert.deepEqual(await result, { forbidden: true })
    else await assert.rejects(result)
    t.mock.restoreAll()
  }
})

test("subscriptions are key-local and repeated navigation releases every listener", async (t) => {
  const { store: s, requests: r } = setup(t)
  let calls = 0
  const off = s.subscribe("a", () => calls++)
  r[0].ok(1)
  await tick()
  const snapshot = s.get("a")
  const initial = calls
  for (let i = 0; i < 100; i++) {
    const leave = s.subscribe("b", () => calls++)
    if (!i) r[1].ok(2)
    await tick()
    leave()
    await tick()
  }
  assert.equal(r.length, 2)
  assert.equal(calls, initial + 2)
  assert.equal(s.get("a"), snapshot)
  off()
  await tick()
  s.invalidate()
  await tick()
  s.recheck()
  s.stop()
  assert.equal(calls, initial + 2)
  assert.equal(r.length, 2)
})
test("overlapping invalidations reject late errors and a stopped instance cannot share with a replacement", async (t) => {
  const { store: s, requests: r, expired } = setup(t)
  s.subscribe("x", noop)
  s.invalidate()
  await tick()
  r[1].ok("new")
  await tick()
  r[0].resolve({ denied: true })
  await tick()
  assert.equal(s.get("x").data, "new")
  assert.equal(expired(), 0)
  s.refresh("x")
  s.stop()
  const replacement = createClubReads(
    async () => ({ data: "separate", until: 1e7, rollover: 1e6 }),
    noop
  )
  t.after(() => replacement.stop())
  replacement.subscribe("x", noop)
  assert.equal(replacement.get("x").data, undefined)
  r[2].ok("obsolete")
  await tick()
  assert.equal(replacement.get("x").data, "separate")
  assert.equal(s.size(), 0)
})
