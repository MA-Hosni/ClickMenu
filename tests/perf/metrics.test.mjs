import { test } from "node:test"
import assert from "node:assert/strict"
import { summarize, ledger, runStep, report } from "./metrics.mjs"

test("report separates cold, warm and rejected runs and counts incomplete requests", () => {
  const data = {
    passed: false,
    requests: [{ status: 200 }, { status: 500 }, { status: "timeout" }, {}],
    record: [
      { action: "checkout", phase: "first", visible: 100 },
      { action: "checkout", phase: "warm-0", visible: 10 },
    ],
  }
  const result = report(data)
  assert.equal(result.errors, 3)
  assert.equal(result.timeouts, 1)
  assert.equal(result.errorRate, 0.75)
  assert.equal(result.valid, false)
  assert.equal(result.groups["warm-0"].mean, 10)
})

test("retain extremes, suppress sparse tails and use nearest ranks", () => {
  assert.deepEqual(summarize([4, 1, 2, 3]), {
    n: 4,
    min: 1,
    median: 2.5,
    mean: 2.5,
    max: 4,
    sd: Math.sqrt(1.25),
  })
  const samples = Array.from({ length: 500 }, (_, i) => i + 1)
  assert.equal(summarize(samples).p99, 495)
  assert.equal(summarize(samples.slice(0, 100)).p95, 95)
  assert.equal(summarize(samples.slice(0, 30)).p75, 23)
  for (const bad of [[], [NaN], [-1]]) assert.throws(() => summarize(bad))
})

test("late setup failures retain ownership, duplicate observation fails and private fields never export", () => {
  const log = ledger()
  const req = {
    url: () => "https://localhost/api/private/secret?token=secret",
    method: () => "GET",
  }
  log.start(req, "setup")
  assert.throws(() => log.start(req, "measured"))
  assert.throws(() => log.check([]))
  log.end(req, 500)
  assert.throws(() => log.end(req, 200))
  assert.throws(() => log.check([]))
  assert.equal(log.rows[0].phase, "setup")
  assert.ok(!JSON.stringify(log.rows).includes("secret"))
})

test("cancellation, missing route, wrong status and timeout cannot count as acceptance", () => {
  for (const code of ["cancel", "timeout", 200, 201]) {
    const log = ledger()
    const req = {
      url: () => "https://localhost/api/dine-in/orders",
      method: () => "POST",
    }
    log.start(req, "warm")
    log.end(req, code)
    assert.throws(() => log.check(["/api/me"]))
    if (code === 201) log.check(["/api/dine-in/orders"])
    else assert.throws(() => log.check(["/api/dine-in/orders"]))
  }
})

test("interrupt and failure release the resource exactly once", async () => {
  let closed = 0
  for (const signal of [AbortSignal.abort(), new AbortController().signal]) {
    await assert.rejects(
      runStep(
        signal,
        async () => {
          throw Error("failed")
        },
        async () => {
          closed++
        }
      )
    )
  }
  assert.equal(closed, 2)
})

test("only a replaced Tables setup read can be classified as superseded", () => {
  const log = ledger()
  const read = () => ({
    url: () => "https://localhost/api/admin/tables/overview?service=1",
    method: () => "GET",
  })
  const a = read(),
    b = read()
  log.start(a, "setup")
  log.end(a, "cancel")
  assert.throws(() => log.check([]))
  log.start(b, "setup")
  log.end(b, 200)
  log.check([])
  const result = report({ passed: true, requests: log.rows, record: [] })
  assert.equal(result.superseded, 1)
  assert.equal(result.errors, 1)
  const c = read()
  log.start(c, "setup")
  log.end(c, "cancel")
  assert.throws(() => log.check([]))
})
