import test from "node:test"
import assert from "node:assert/strict"
import { createRequire } from "node:module"
import "tsx/cjs"
const { createProfiles, profileKey } = createRequire(import.meta.url)(
  "../../features/admin/club/profile-read.ts"
)
const tick = () => new Promise((resolve) => setImmediate(resolve))
const key = (section = "summary", member = "a", page = "0") =>
  profileKey({ member, section, page })
const noop = () => {}
function setup(t) {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 1000 })
  const calls = []
  let expired = 0
  const s = createProfiles(() => expired++)
  t.after(() => s.stop())
  t.mock.method(globalThis, "fetch", async (_, { body, signal }) => {
    const { member } = JSON.parse(body)
    const gate = Promise.withResolvers()
    calls.push({
      signal,
      ...gate,
      ok: (extra = {}) =>
        gate.resolve({
          people: [
            {
              id: member,
              full_name: "Test",
              rank: 0,
              code: "abc",
              revision: "1",
              phone: "",
              email: "",
              birthday: "2000-01-01",
              language: "en",
              visits: 0,
              spend: "0",
            },
          ],
          detail: { finances: {}, frequent: [], visits: [], mail: [] },
          tiers: [{}],
          offers: [],
          grants: [],
          config: {
            revision: "1",
            zone: "Africa/Tunis",
            directoryDayMs: "900000",
          },
          expiresAt: 999999,
          ...extra,
        }),
    })
    return { ok: true, json: () => gate.promise }
  })
  async function visit(k) {
    const before = calls.length
    const leave = s.subscribe(k, noop)
    if (calls.length > before) calls.at(-1).ok()
    await tick()
    assert.ok(s.get(k).data)
    leave()
    await tick()
  }
  return {
    s,
    calls,
    visit,
    expired: () => expired,
    advance: (n) => t.mock.timers.tick(n),
  }
}
test("profile identities canonicalize page zero and separate filters, origin and redemption", () => {
  assert.equal(
    key("history"),
    profileKey({ state: "", member: "a", section: "history", previous: [{}] })
  )
  const history = { member: "a", section: "history" }
  const visit = { ...history, section: "visits", visit: "v", redemption: "r" }
  const ids = [
    key(),
    key("summary", "b"),
    key("history"),
    key("mail"),
    key("visits"),
    key("visits", "a", "1"),
    profileKey({ ...history, state: "held" }),
    profileKey({ ...history, origin: "points" }),
    profileKey(visit),
    profileKey({ ...visit, visit: "x" }),
    profileKey({ ...visit, redemption: "y" }),
  ]
  assert.equal(new Set(ids).size, ids.length)
  assert.equal(key("gift"), "")
})
test("empty pages share one refresh and hard expiry keeps its operation", async (t) => {
  const { s, visit, advance, calls } = setup(t)
  await visit(key("visits"))
  await visit(key("visits"))
  assert.equal(calls.length, 1)
  advance(51000)
  const k = key("visits")
  s.subscribe(k, noop)
  s.subscribe(k, noop)
  assert.deepEqual(s.get(k).data.detail.visits, [])
  advance(9000)
  assert.equal(s.get(k).data, undefined)
  assert.equal(s.identity("a"), undefined)
  assert.equal(calls.length, 2)
  assert.equal(calls[1].signal.aborted, false)
  calls[1].ok()
  await tick()
  assert.ok(s.identity("a"))
})
test("invalidation fences a decoded refresh and keeps unrelated identities", async (t) => {
  const { s, calls, visit, advance } = setup(t)
  await visit(key("mail", "b"))
  await visit(key())
  advance(16000)
  await visit(key("mail", "b"))
  s.subscribe(key(), noop)
  await tick()
  assert.equal(calls.length, 3)
  calls[2].ok()
  await Promise.resolve()
  s.invalidate("a")
  await tick()
  assert.equal(s.identity("a"), undefined)
  assert.ok(s.identity("b"))
  assert.ok(calls[2].signal.aborted)
  calls[3].ok()
  await tick()
  assert.ok(s.get(key()).data)
})
test("logout after decode before publication cannot repopulate the generation", async (t) => {
  const { s, calls, expired } = setup(t)
  s.subscribe(key(), noop)
  await tick()
  calls[0].ok({ expiresAt: 1 })
  await Promise.resolve()
  s.stop()
  await tick()
  assert.equal(s.size(), 0)
  assert.equal(expired(), 0)
  assert.equal(s.identity("a"), undefined)
})
test("hidden, failed, malformed, retry and authorization expiry", async (t) => {
  const { s, calls, expired, advance, visit } = setup(t)
  await visit(key())
  s.subscribe(key("mail"), noop)
  await tick()
  s.pause()
  calls[1].ok()
  await tick()
  assert.equal(s.size(), 0)
  s.resume()
  calls[2].ok({ detail: {} })
  await tick()
  assert.ok(s.get(key("mail")).failed)
  s.refresh(key("mail"))
  calls[3].ok({ expiresAt: 1050 })
  await tick()
  advance(50)
  assert.equal(expired(), 1)
  assert.equal(s.size(), 0)
})
test("LRU evicts all sixth-customer predecessors and caps each history and total", async (t) => {
  const { s, visit } = setup(t)
  for (const m of "abcde") await visit(key("summary", m))
  await visit(key())
  await visit(key("summary", "f"))
  assert.equal(s.identity("b"), undefined)
  assert.ok(s.identity("a"))
  for (const m of "acdef")
    for (const section of ["history", "visits", "mail"]) {
      for (let i = 0; i < 5; i++) await visit(key(section, m, String(i)))
      assert.equal(s.get(key(section, m, "1")).data, undefined)
      assert.ok(s.get(key(section, m, "2")).data)
      assert.ok(s.size() <= 25)
    }
  assert.equal(s.size(), 25)
})
test("earlier reward boundary drops the stale page even inside fresh time", async (t) => {
  const { s, calls, advance } = setup(t)
  const k = key("history")
  s.subscribe(k, noop)
  calls[0].ok({ detail: { rewardBoundary: "1010" } })
  await tick()
  assert.equal(s.fresh(k), true)
  advance(10)
  assert.equal(s.get(k).data, undefined)
  assert.equal(calls.length, 2)
  calls[1].ok()
  await tick()
  assert.ok(s.fresh(k))
})
test("revision change on another page removes incompatible data", async (t) => {
  const { s, calls, visit } = setup(t)
  await visit(key())
  const prior = s.identity("a")
  s.subscribe(key("history"), noop)
  calls[1].ok({
    people: [{ ...prior.people[0], revision: "2", full_name: "Updated" }],
  })
  await tick()
  assert.equal(s.get(key()).data, undefined)
  assert.equal(s.identity("a").people[0].full_name, "Updated")
})
test("failed background refresh leaves the original deadline and requires manual recovery", async (t) => {
  const { s, calls, advance, visit } = setup(t)
  const k = key()
  await visit(k)
  advance(15000)
  s.subscribe(k, noop)
  calls[1].reject(Error())
  await tick()
  assert.ok(s.get(k).failed && s.get(k).data)
  advance(45000)
  assert.equal(s.identity("a"), undefined)
  assert.equal(calls.length, 2)
  s.refresh(k)
  calls[2].ok()
  await tick()
  assert.ok(s.get(k).data)
})
for (const status of [401, 403])
  test("denial clears all profile pages " + status, async (t) => {
    const { s, visit, expired } = setup(t)
    await visit(key())
    globalThis.fetch.mock.mockImplementation(async () => ({ status }))
    s.subscribe(key("mail"), noop)
    await tick()
    assert.equal(s.size(), 0)
    assert.equal(expired(), 1)
  })

const midnight = {
  config: { revision: "1", zone: "Pacific/Auckland", directoryDayMs: "100" },
}
test("restaurant day rollover refreshes Summary without purging email history", async (t) => {
  const { s, calls, advance, visit } = setup(t)
  await visit(key("mail"))
  s.subscribe(key(), noop)
  calls[1].ok(midnight)
  await tick()
  advance(100)
  assert.equal(s.get(key()).data, undefined)
  assert.ok(s.get(key("mail")).data)
  assert.equal(calls.length, 3)
  calls[2].ok()
  await tick()
  assert.ok(s.get(key()).data)
})
test("a decode spanning restaurant midnight retires before publication and hidden restore rereads", async (t) => {
  const { s, calls, advance } = setup(t)
  s.subscribe(key(), noop)
  await tick()
  advance(101)
  calls[0].ok(midnight)
  await tick()
  assert.equal(s.identity("a"), undefined)
  advance(500)
  calls[1].ok(midnight)
  await tick()
  assert.ok(s.get(key()).data)
  s.pause()
  advance(101)
  s.resume()
  assert.equal(s.identity("a"), undefined)
  calls[2].ok()
  await tick()
  assert.ok(s.fresh(key()))
})
