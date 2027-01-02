import { createRequire } from "node:module"
import test from "node:test"
import assert from "node:assert/strict"
import "tsx/cjs"
const { directoryKey, createDirectory, readDirectory } = createRequire(import.meta.url)(
  "../../features/admin/club/directory-read.ts"
)

test("directory identity tracks every predicate and cursor, never editor metadata", () => {
  const q = { q: "  آية É ", month: "2", available: true, sort: "name" }
  const key = directoryKey(q)
  assert.equal(
    key,
    directoryKey({
      previous: [{}],
      q: "آية É",
      sort: "name",
      month: "2",
      available: true,
      member: "ignored",
    })
  )
  assert.equal(
    directoryKey({}),
    directoryKey({ q: " ", sort: "recent", page: "0", available: false, spend: "0" })
  )
  for (const field of [
    "q",
    "month",
    "level",
    "rank",
    "joined",
    "last",
    "spend",
    "stamps",
    "sort",
    "page",
    "cursor",
    "available",
  ])
    assert.notEqual(
      key,
      directoryKey({
        ...q,
        [field]:
          field === "available"
            ? false
            : field === "cursor"
              ? { scope: "a", value: "1", id: "x" }
              : "1",
      })
    )
})
test("leaving retains only bounded submitted navigation, mutation drops ancestry and pause forgets it", (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 100 })
  const d = createDirectory(() => {})
  const q = { section: "customers", q: "É", cursor: { scope: "a", value: "1", id: "x" }, page: "1" }
  d.apply(q)
  assert.equal(d.current().page, "1")
  d.invalidate()
  assert.equal(d.current().q, "É")
  assert.equal(d.current().cursor, undefined)
  t.mock.timers.tick(60000)
  assert.equal(d.current().q, undefined)
  d.apply(q)
  d.pause()
  assert.equal(d.current().q, undefined)
  d.stop()
})
test("directory refuses malformed success and treats both staff denials as terminal", async (t) => {
  const signal = new AbortController().signal
  for (const status of [401, 403, 429, 200]) {
    t.mock.method(globalThis, "fetch", async () =>
      Response.json({}, { status, headers: { "Retry-After": "7" } })
    )
    const promise = readDirectory(directoryKey({}), signal)
    if (status === 200) await assert.rejects(promise)
    else assert.deepEqual(await promise, status === 429 ? { retry: 7 } : { denied: true })
    t.mock.restoreAll()
  }
})

const flush = () => new Promise((resolve) => setImmediate(resolve))
function response(day = 600000) {
  return Response.json({
    expiresAt: 500000,
    config: { directoryDayMs: String(day), zone: "Africa/Tunis", total: "1" },
    people: [
      {
        id: "a",
        full_name: "Synthetic",
        email: "a@example.invalid",
        code: "ABCDEFGH",
        rank: 0,
        spend: "0",
        visits: 0,
        latest: null,
        phone: "excluded",
      },
    ],
    tiers: [{ rank: 0, level: "base", archived: false, presentation: null }],
    next: null,
    detail: { private: true },
  })
}
function controlled(t) {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 1000 })
  const calls = []
  t.mock.method(globalThis, "fetch", (_, init) => {
    const task = Promise.withResolvers()
    calls.push({ ...task, signal: init.signal, query: JSON.parse(init.body) })
    return task.promise
  })
  let lost = 0
  const store = createDirectory(() => lost++)
  t.after(() => store.stop())
  const listen = (q) => store.subscribe(directoryKey({ q }), () => {})
  const get = (q) => store.get(directoryKey({ q }))
  return { store, calls, listen, get, lost: () => lost, advance: (n) => t.mock.timers.tick(n) }
}
test("a late A and failed B cannot win after A → B → A or repopulate a paused owner", async (t) => {
  const { store, calls, listen, get } = controlled(t)
  const a = listen("A")
  a()
  await flush()
  const b = listen("B")
  b()
  await flush()
  listen("A")
  listen("A")
  assert.equal(calls.length, 3)
  calls[2].resolve(response())
  await flush()
  const page = get("A").data
  assert.equal(page.people.length, 1)
  assert.equal("phone" in page.people[0], false)
  assert.equal("detail" in page, false)
  calls[0].resolve(Response.json({}, { status: 401 }))
  calls[1].reject(Error())
  await flush()
  assert.equal(get("A").data, page)
  store.refresh(directoryKey({ q: "A" }))
  store.pause()
  assert.equal(calls[3].signal.aborted, true)
  calls[3].resolve(response())
  await flush()
  assert.equal(store.size(), 0)
  store.resume()
  assert.equal(calls.length, 5)
  assert.equal(get("A").data, undefined)
})
test("a delayed prior-day response cannot cross restaurant midnight or a session change", async (t) => {
  const { store, calls, listen, get, advance, lost } = controlled(t)
  listen("A")
  advance(1200)
  calls[0].resolve(response(1000))
  await flush()
  assert.equal(get("A").data, undefined)
  advance(500)
  calls[1].resolve(response(3000))
  await flush()
  assert.ok(get("A").data)
  advance(3000)
  assert.equal(get("A").data, undefined)
  assert.equal(calls.length, 3)
  listen("B")
  calls[2].resolve(Response.json({}, { status: 403 }))
  await flush()
  assert.equal(lost(), 1)
  assert.equal(calls[3].signal.aborted, true)
  calls[3].resolve(response())
  await flush()
  assert.equal(store.size(), 0)
})
test("failed refresh cannot extend private data lifetime or retry without bound", async (t) => {
  const { store, calls, listen, get, advance } = controlled(t)
  listen("A")
  calls[0].resolve(response())
  await flush()
  advance(15000)
  store.recheck()
  calls[1].resolve(Response.json({}, { status: 503 }))
  await flush()
  assert.equal(get("A").failed, true)
  assert.ok(get("A").data)
  advance(45000)
  assert.equal(get("A").data, undefined)
  assert.equal(calls.length, 2)
  store.refresh(directoryKey({ q: "A" }))
  calls[2].resolve(response())
  await flush()
  assert.ok(get("A").data)
})
test("invalidate detaches the mounted cursor before any queued reload, even after selection expiry", async t => {
  const { store, calls, advance } = controlled(t)
  const query = { section:"customers", sort:"spend", q:"Boundary", month:"2" }
  const page = { ...query, page:"1", cursor:{id:"x", value:"1", scope:"s"}, previous:[undefined] }
  store.apply(page)
  advance(60001)
  let resets = 0
  const key = directoryKey(page)
  const leave = store.subscribe(key, () => {}, () => resets++)
  store.invalidate()
  store.invalidate()
  await flush()
  assert.equal(calls.length, 1)
  assert.equal(resets, 1)
  assert.ok(calls[0].signal.aborted)
  leave()
  const first = directoryKey(query)
  store.subscribe(first, () => {})
  calls[0].resolve(response())
  await flush()
  assert.equal(store.get(key).data, undefined)
  assert.deepEqual(calls[1].query, {action:"read", ...query})
  store.invalidate()
  store.invalidate()
  await flush()
  assert.equal(calls.length, 3)
  store.stop()
  store.invalidate()
  await flush()
  assert.equal(calls.length, 3)
})
