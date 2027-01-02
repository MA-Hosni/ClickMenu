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
function setup(t, policy) {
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
    () => expired++, policy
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

test("a replacement sampled before midnight and delivered late recovers without interaction", async (t) => {
  const { store: s, requests: r, advance } = setup(t)
  s.subscribe("today", noop)
  r[0].ok("day D", 1e7, 2000)
  await tick()
  advance(999)
  assert.equal(s.get("today").data, "day D")
  advance(1)
  assert.equal(r.length, 2)
  assert.equal(s.get("today").data, undefined)
  advance(101)
  r[1].ok("obsolete D", 1e7, 2100)
  await tick()
  assert.equal(s.get("today").data, undefined)
  advance(499)
  assert.equal(r.length, 2)
  advance(1)
  assert.equal(r.length, 3, "expected automatic recovery after expired replacement")
  r[2].ok("day D+1")
  await tick()
  assert.deepEqual(s.get("today"), { data: "day D+1" })
  advance(60000)
  assert.equal(r.length, 3)
})

async function late(req, until = 1e7) {
  req.ok("expired", until, Date.now())
  await tick()
}

for (const delta of [-1, 0, 1])
  test("rollover response received at deadline " + delta + " ms", async (t) => {
    const { store: s, requests: r, advance } = setup(t)
    s.subscribe("x", noop)
    advance(100 + delta)
    r[0].ok("D", 1e7, 1100)
    await tick()
    if (delta < 0) assert.equal(s.get("x").data, "D")
    else {
      assert.deepEqual(s.get("x"), { pending: true })
      advance(2000)
      assert.equal(r.length, 2)
      r[1].ok("next")
      await tick()
      assert.deepEqual(s.get("x"), { data: "next" })
    }
  })

test("two delayed attempts only, even with focus, Strict Mode and duplicate readers", async (t) => {
  const { store: s, requests: r, advance } = setup(t)
  const leave = s.subscribe("x", noop)
  await late(r[0])
  leave()
  s.subscribe("x", noop)
  s.subscribe("x", noop)
  s.recheck()
  advance(500)
  await late(r[1])
  advance(999)
  s.recheck()
  assert.equal(r.length, 2)
  advance(1)
  await late(r[2])
  assert.deepEqual(s.get("x"), { failed: true })
  s.recheck()
  s.subscribe("x", noop)
  advance(600000)
  assert.equal(r.length, 3)
  s.refresh("x")
  s.refresh("x")
  assert.equal(r.length, 4)
  r[3].ok("manual")
  await tick()
  assert.deepEqual(s.get("x"), { data: "manual" })
})

test("second attempt can succeed and restore the full allowance next time", async (t) => {
  const { store: s, requests: r, advance } = setup(t)
  s.subscribe("x", noop)
  for (let i = 0; i < 6; i += 3) {
    await late(r[i])
    advance(500)
    await late(r[i + 1])
    advance(1000)
    r[i + 2].ok("new day", 1e7, Date.now() + 100)
    await tick()
    assert.deepEqual(s.get("x"), { data: "new day" })
    advance(100)
  }
  assert.equal(r.length, 7)
})

for (const key of [
  "period=yesterday",
  "period=week",
  "period=custom&from=2026-01-01&to=2026-01-03",
  "period=today&page=1",
  null,
]) {
  test("last owner leaves during backoff for " + (key ?? "another section"), async (t) => {
    const { store: s, requests: r, advance } = setup(t)
    const off = s.subscribe("period=today", noop)
    await late(r[0])
    off()
    if (key) s.subscribe(key, noop)
    await tick()
    advance(5000)
    assert.deepEqual(
      r.map((x) => x.key),
      key ? ["period=today", key] : ["period=today"]
    )
    assert.equal(s.size(), key ? 1 : 0)
    s.subscribe("period=today", noop)
    assert.equal(r.at(-1).key, "period=today")
    assert.equal(r.length, key ? 3 : 2)
  })
}

for (const action of ["manual", "invalidate", "pause", "stop"]) {
  test(action + " supersedes scheduled recovery", async (t) => {
    const { store: s, requests: r, advance } = setup(t)
    s.subscribe("x", noop)
    await late(r[0])
    if (action === "manual") s.refresh("x")
    else s[action]()
    await tick()
    advance(2000)
    if (action === "stop" || action === "pause") {
      assert.equal(s.size(), 0)
      assert.equal(r.length, 1)
      s.resume()
      if (action === "stop") {
        assert.equal(r.length, 1)
        return
      }
    }
    assert.equal(r.length, 2)
    r[1].ok("live")
    await tick()
    advance(5000)
    assert.equal(s.get("x").data, "live")
    assert.equal(r.length, 2)
  })
}

for (const obsolete of [{ denied: true }, { data: "D", until: 1e7, rollover: 1e6 }])
  test("invalidated recovery ignores obsolete " + Object.keys(obsolete)[0], async (t) => {
    const { store: s, requests: r, advance, expired } = setup(t)
    s.subscribe("x", noop)
    await late(r[0])
    advance(500)
    s.invalidate()
    s.invalidate()
    await tick()
    assert.ok(r[1].signal.aborted)
    r[2].ok("current")
    await tick()
    r[1].resolve(obsolete)
    await tick()
    advance(3000)
    assert.equal(expired(), 0)
    assert.equal(s.get("x").data, "current")
    assert.equal(r.length, 3)
  })

for (const until of [1000, 1200, 1500, 1600])
  test("session expiration wins at " + until, async (t) => {
    const { store: s, requests: r, advance, expired } = setup(t)
    s.subscribe("x", noop)
    await late(r[0], until)
    advance(500)
    advance(100)
    if (r[1]) {
      assert.ok(r[1].signal.aborted)
      r[1].ok("private")
      await tick()
    }
    assert.equal(r.length, until > 1500 ? 2 : 1)
    assert.equal(expired(), 1)
    assert.equal(s.size(), 0)
  })

test("a shared cooldown at midnight defers the replacement without spending an attempt", async (t) => {
  const { store: s, requests: r, advance } = setup(t)
  s.subscribe("x", noop)
  r[0].ok("D", 1e7, 2000)
  await tick()
  s.refresh("x")
  r[1].resolve({ retry: 3 })
  await tick()
  advance(1000)
  assert.deepEqual(s.get("x"), { pending: true })
  advance(1999)
  assert.equal(r.length, 2)
  advance(1)
  assert.equal(r.length, 3)
  await late(r[2])
  advance(500)
  await late(r[3])
  advance(1000)
  assert.equal(r.length, 5)
})

for (const exit of ["active", "leave", "expire"])
  test("extended shared cooldown during recovery, " + exit, async (t) => {
    const { store: s, requests: r, advance } = setup(t)
    const off = s.subscribe("x", noop)
    const a = s.subscribe("a", noop),
      b = s.subscribe("b", noop)
    await late(r[0], exit === "expire" ? 3000 : 1e7)
    r[1].resolve({ retry: 1 })
    await tick()
    a()
    advance(300)
    r[2].resolve({ retry: 3 })
    await tick()
    b()
    s.refresh("x")
    if (exit === "leave") {
      off()
      s.subscribe("other", noop)
    }
    await tick()
    advance(2999)
    assert.equal(r.length, 3)
    advance(1)
    assert.equal(r.length, exit === "active" ? 4 : 3)
    if (exit === "active") assert.equal(r[3].key, "x")
    if (exit === "expire") assert.equal(s.size(), 0)
  })

for (const error of ["429", "timeout", "denied", "forbidden", "network"])
  test("recovery does not retry ordinary errors: " + error, async (t) => {
    const { store: s, requests: r, advance, expired } = setup(t)
    s.subscribe("x", noop)
    await late(r[0])
    advance(500)
    if (error === "timeout") advance(18000)
    else if (error === "network") r[1].reject(Error())
    else r[1].resolve(error === "429" ? { retry: 2 } : { [error]: true })
    await tick()
    if (error === "429") {
      advance(1999)
      s.refresh("x")
      assert.equal(r.length, 2)
    }
    advance(60000)
    assert.equal(r.length, 2)
    if (error === "denied") {
      assert.equal(expired(), 1)
      assert.equal(s.size(), 0)
      return
    }
    assert.ok(s.get("x").failed)
    s.refresh("x")
    assert.equal(r.length, 3)
  })

test("hard discard hides the report without restarting an authorized refresh", async (t) => {
  const { store: s, requests: r, advance } = setup(t)
  s.subscribe("period=today", noop)
  r[0].ok(1)
  await tick()
  advance(299500)
  s.refresh("period=today")
  advance(500)
  assert.equal(s.get("period=today").data, undefined)
  assert.equal(r.length, 2)
  assert.ok(!r[1].signal.aborted)
  r[1].ok(2)
  await tick()
  assert.equal(s.get("period=today").data, 2)
})

test("300 distinct canonical dates stay bounded while inactive and drain without polling", async (t) => {
  const { store: s, requests: r, advance } = setup(t)
  const keys = new Set()
  for (let i = 0; i < 300; i++) {
    const date = new Date(Date.UTC(2026, 0, i + 1)).toISOString().slice(0, 10)
    const key = reportQuery("period=custom&from=" + date + "&to=" + date)
    keys.add(key)
    const off = s.subscribe(key, noop)
    r[i].ok(i)
    await tick()
    off()
    await tick()
    assert.equal(s.size(), Math.min(12, i + 1))
  }
  assert.equal(keys.size, 300)
  advance(300000)
  s.recheck()
  assert.equal(s.size(), 0)
  assert.equal(r.length, 300)
})

test("midnight away from Club evicts the inactive day without a replacement until return", async (t) => {
  const { store: s, requests: r, advance } = setup(t)
  const off = s.subscribe("period=today", noop)
  r[0].ok(1, 1e7, 2000)
  await tick()
  off()
  await tick()
  advance(1000)
  s.recheck()
  assert.equal(s.size(), 0)
  assert.equal(r.length, 1)
  s.subscribe("period=today", noop)
  assert.equal(r.length, 2)
  assert.equal(s.get("period=today").data, undefined)
})

test("directory discards at 60s without restarting a stale read, then purges on mutation", async t => {
  const { store, requests, advance } = setup(t, { fresh: 15000, retain: 60000, limit: 4 })
  const leave = store.subscribe("a", noop)
  requests[0].ok("old")
  await tick()
  leave()
  advance(14999)
  store.subscribe("a", noop)
  assert.equal(requests.length, 1)
  advance(1)
  store.recheck()
  assert.equal(requests.length, 2)
  requests[1].resolve({retry:1})
  await tick()
  advance(44999)
  store.recheck()
  assert.equal(store.get("a").data,"old")
  advance(1)
  assert.equal(store.get("a").data,undefined)
  assert.equal(requests.length,3)
  assert.equal(requests[2].signal.aborted,false)
  store.purge()
  requests[2].ok("late")
  await tick()
  assert.equal(requests.length,4)
  assert.equal(store.get("a").data,undefined)
  requests[3].ok("confirmed")
  await tick()
  assert.equal(store.get("a").data,"confirmed")
})

test("300 directory identities retain four pages and release inactive subscriptions",async t=>{
  const {store, requests}=setup(t,{fresh:15000,retain:60000,limit:4})
  for(let i=0;i<300;i++){
    const leave=store.subscribe(String(i),noop)
    requests.at(-1).ok(i)
    await tick()
    leave()
    await tick()
    assert.ok(store.size()<=4)
  }
  assert.equal(store.size(),4)
  store.purge()
  await tick()
  assert.equal(requests.length,300)
  assert.equal(store.size(),0)
})
