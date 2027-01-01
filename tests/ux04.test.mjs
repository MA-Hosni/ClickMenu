import test from "node:test"
import assert from "node:assert/strict"
import { createRequire } from "node:module"
import "./support/register-types.mjs"
const { createRead, sectionName } = createRequire(import.meta.url)(
  "../features/storefront/member-reads.ts"
)

test("Only Club destinations survive direct entry", () => {
  for (const s of ["profile", "history", "card", "rewards", "stamps"])
    assert.equal(sectionName(s), s)
  for (const s of [null, "logout", "__proto__"])
    assert.equal(sectionName(s), "overview")
})
test("Matching reads share work, respect deadlines and discard invalidated completions", async () => {
  let now = 0,
    calls = 0
  const read = createRead(10, () => now)
  const pending = Promise.withResolvers()
  const load = () => {
    calls++
    return pending.promise
  }
  const first = read.get("a", load),
    second = read.get("a", load)
  pending.resolve({ ok: true, data: "Sam", until: 20 })
  await Promise.all([first, second])
  await read.get("a", load)
  assert.equal(calls, 1)
  now = 11
  assert.equal(read.peek("a")?.data, "Sam")
  const gate = Promise.withResolvers()
  let signal
  const stale = read.get("a", (s) => {
    signal = s
    return gate.promise
  })
  assert.equal(read.peek("a")?.data, "Sam")
  assert.equal(read.peek("b"), undefined)
  read.clear()
  assert.ok(signal.aborted)
  gate.resolve({ ok: true, data: "Sam" })
  assert.equal(await stale, undefined)
  assert.equal(read.peek("a"), undefined)
  await read.get("b", load)
  now = 20
  assert.equal(read.peek("b"), undefined)
  read.clear()
})
test("Rate limiting prevents duplicate reads even with explicit refresh", async () => {
  let calls = 0
  const read = createRead(10)
  const load = async () => {
    calls++
    return { ok: false, retry: 30 }
  }
  await read.get("a", load)
  read.invalidate()
  await read.get("a", load, true)
  assert.equal(calls, 1)
  read.clear()
})

test("An empty slot rejects a late completion even when transport ignores abort", async () => {
  const read = createRead(15000)
  const old = Promise.withResolvers()
  const fresh = Promise.withResolvers()
  const first = read.get("session", () => old.promise)
  assert.equal(read.peek("session"), undefined)
  read.invalidate()
  const next = read.get("session", () => fresh.promise)
  old.resolve({ ok: true, data: "before" })
  assert.equal(await first, undefined)
  assert.equal(read.get("session", assert.fail), next)
  fresh.resolve({ ok: true, data: "after" })
  await next
  assert.equal(read.peek("session").data, "after")
  read.clear()
})
