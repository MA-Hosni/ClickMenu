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

const { createMemberReads } = createRequire(import.meta.url)(
  "../components/customer/club/member-store.ts"
)
const generation = "a".repeat(43)
const signedIn = () => ({
  ok: true,
  data: { member: { fullName: "Sam" }, generation, serverTime: 0, expiresAt: 60000 },
})

test("Verification cannot reuse an anonymous read started before the cookie changed", async t => {
  const anonymous = Promise.withResolvers()
  let calls = 0
  const reads = createMemberReads(async () => ++calls === 1 ? anonymous.promise : signedIn())
  t.after(reads.clear)
  const before = reads.session()
  const confirmation = reads.session("verify")
  const peer = reads.session()
  anonymous.resolve({ ok: true, data: { member: null } })
  assert.equal((await confirmation)?.data.generation, generation)
  assert.equal((await peer)?.data.generation, generation)
  assert.equal(await before, undefined)
  assert.equal(calls, 2)
})

test("A failed Club read does not suppress checkout profile reconciliation", async t => {
  const reads = createMemberReads(async () => ({ ok: false, status: 503 }))
  const stop = reads.listen()
  t.after(stop)
  let refreshes = 0
  const unsubscribe = reads.subscribeAccount(() => refreshes++)
  t.after(unsubscribe)
  await reads.session()
  const notice = (profile, revision) => reads.channel.onmessage({ data: { profile, revision } })
  notice("invalid", 2)
  notice(generation, 0)
  assert.equal(refreshes, 0)
  notice(generation, 2)
  notice(generation, 2)
  notice(generation, 1)
  assert.equal(refreshes, 1)
  assert.equal(reads.identity.peek("session"), undefined)
  notice(generation, 3)
  assert.equal(refreshes, 2)
})

test("A pending first session and its later confirmation notify checkout only once", async t => {
  const pending = Promise.withResolvers()
  let calls = 0
  const reads = createMemberReads(async () => ++calls === 1 ? pending.promise : signedIn())
  t.after(reads.clear)
  t.after(reads.listen())
  let refreshes = 0
  t.after(reads.subscribeAccount(() => refreshes++))
  const first = reads.session()
  const notice = (profile, revision) => reads.channel.onmessage({ data: { profile, revision } })
  notice(generation, 2)
  assert.equal(refreshes, 1)
  pending.resolve(signedIn())
  await first
  assert.equal(calls, 2)
  notice("b".repeat(43), 3)
  notice(generation, 2)
  assert.equal(refreshes, 1)
  notice(generation, 3)
  assert.equal(refreshes, 2)
})

test("Verification invalidates identity without bypassing session Retry-After", async t => {
  let calls = 0
  const reads = createMemberReads(async () => {
    calls++
    return { ok: false, status: 429, retry: 60 }
  })
  t.after(reads.clear)
  await reads.session()
  const result = await reads.session("verify")
  assert.equal(result.ok, false)
  assert.ok(result.retry > 0)
  assert.equal(calls, 1)
})
