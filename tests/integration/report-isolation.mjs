import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { createRequire } from "node:module"

export async function isolation({ readReport, q, block, login, a, b, sessionCookie, sha256, tx }) {
  const ip = "127.0.0.1",
    other = "127.0.0.2"
  const ipKey = "report-ip:" + (await sha256(ip)),
    altKey = "report-ip:" + (await sha256(other))
  const device = "report-device:" + (await sha256("a")),
    coworker = "report-device:" + (await sha256("b"))
  const badKey = "report-invalid:" + (await sha256(ip))
  const read = (cookie, address = ip) =>
    readReport(cookie, address, new URLSearchParams("period=all"), new AbortController().signal)
  const status = (...args) =>
    read(...args).then(
      () => 200,
      (e) => {
        if (!e.status) throw e
        return e.status
      }
    )
  const count = async (key) =>
    (await q("select count from rate_limits where key=$1", [key])).rows[0]?.count ?? 0
  // Seed a newer fixed window so a wall-clock rollover cannot split the exercise.
  const seed = async (key, n, offset = 2) =>
    q(
      "insert into rate_limits values($1,(floor(extract(epoch from statement_timestamp())/60)::bigint+$3)*60000,$2) on conflict(key) do update set window_start=excluded.window_start,count=excluded.count",
      [key, n, offset]
    )
  const clear = () => q("delete from rate_limits where key like 'report-%'")
  const invalid = sessionCookie(randomBytes(32).toString("hex"), true)
  await clear()
  assert.equal(await status("tabletap_session=malformed"), 401)
  assert.equal(await count(badKey), 0)
  await seed(badKey, 0)
  const start = performance.now()
  assert.equal(await status(invalid), 401)
  console.log("invalid session ms", performance.now() - start)
  const expired = await login("expired")
  await q(
    "update sessions set expires_at=created_at-1, created_at=created_at-10000 where device_id='expired'"
  )
  assert.equal(await status(expired), 401)
  const wrong = await login("wrong")
  await q("update sessions set credential_version=0 where device_id='wrong'")
  assert.equal(await status(wrong), 401)
  assert.equal(await count(badKey), 3)
  assert.deepEqual([await count(ipKey), await count(device), await count(coworker)], [0, 0, 0])
  await seed(badKey, 90)
  const outcomes = []
  for (const address of [ip, other]) {
    const stale = await login("stale" + address)
    await block.query("begin")
    await block.query("delete from sessions where device_id=$1", ["stale" + address])
    const pending = status(stale)
    try {
      const stop = performance.now() + 2000
      while (
        !(
          await q("select 1 from pg_stat_activity where $1=any(pg_blocking_pids(pid))", [
            block.processID,
          ])
        ).rowCount
      )
        assert.ok(performance.now() < stop, "session authorization must reach the row lock")
      const began = performance.now()
      outcomes.push([!!globalThis.__clickMenuReportBusy, await status(b, address)])
      console.log("staff during pending revocation ms", performance.now() - began)
    } finally {
      await block.query("commit")
    }
    assert.equal(await pending, 429)
    assert.equal(await status(stale), 429)
  }
  console.log("during failed auth [aggregation busy, staff status]", outcomes)
  await clear()
  for (const key of [ipKey, device, coworker, altKey]) await seed(key, 0)
  const began = performance.now()
  for (let i = 0; i < 30; i++) await read(a)
  assert.deepEqual([await count(ipKey), await count(device)], [30, 30])
  console.log("30 valid reads ms", performance.now() - began)
  for (let i = 0; i < 60; i++) assert.equal(await status(a), 429)
  const after = [
    await count(ipKey),
    await count(device),
    await status(b),
    await status(a, other),
    await count(altKey),
    await status(b, other),
  ]
  console.log(
    "after device saturation [ip,device,peer,alternate rejection,alternate ip,alternate peer]",
    after
  )
  assert.deepEqual(outcomes, [
    [false, 200],
    [false, 200],
  ])
  assert.deepEqual(after, [30, 30, 200, 429, 0, 200])
  assert.deepEqual([await count(ipKey), await count(coworker), await count(altKey)], [31, 2, 1])
  await seed(ipKey, 89)
  await read(b)
  await assert.rejects(read(b), (e) => e.status === 429 && e.retryAfterSeconds > 0)
  assert.deepEqual([await count(ipKey), await count(coworker)], [90, 3])
  await seed(device, 30, 5)
  await assert.rejects(read(a), (e) => e.status === 429 && e.retryAfterSeconds > 240)
  assert.deepEqual([await count(ipKey), await count(device)], [90, 30])

  // A real authorization lock timeout cannot reserve the aggregation slot.
  await block.query("begin; select from sessions where device_id='b' for update")
  try {
    await assert.rejects(read(b), (e) => e.cause?.code === "55P03" || e.code === "55P03")
  } finally {
    await block.query("rollback")
  }
  assert.equal(globalThis.__clickMenuReportChecks, 0)
  assert.equal(globalThis.__clickMenuReportBusy, false)
  assert.deepEqual([await count(ipKey), await count(coworker)], [90, 3])
  await read(b, other)

  // Independent transactions bypass the process guard, as in separate workers.
  const { chargeReportBudgets } = createRequire(import.meta.url)(
    "../../features/admin/operations/report-admission.ts"
  )
  const address = await sha256(ip),
    one = await sha256("a"),
    two = await sha256("b")
  const race = async (...devices) => {
    let connected = 0
    const gate = Promise.withResolvers()
    const waits = await Promise.all(
      devices.map((id) =>
        tx(async (t) => {
          if (++connected === devices.length) gate.resolve()
          await gate.promise
          return chargeReportBudgets(t, address, id)
        })
      )
    )
    return waits.filter((wait) => wait === 0).length
  }
  await clear()
  // Creation and rollover must use the actual database minute. Align only
  // near its boundary so the concurrent writes share the same window.
  const {
    rows: [clock],
  } = await q(
    "select 60000 - mod(floor(extract(epoch from clock_timestamp())*1000)::bigint,60000)::int as remaining"
  )
  if (clock.remaining < 3000) await new Promise((resolve) => setTimeout(resolve, clock.remaining))
  assert.equal(await race(one, one, two), 3)
  assert.deepEqual([await count(ipKey), await count(device), await count(coworker)], [3, 2, 1])
  await seed(ipKey, 89)
  await seed(device, 29)
  await seed(coworker, 29)
  assert.equal(await race(one, two), 1)
  assert.equal(await count(ipKey), 90)
  assert.equal((await count(device)) + (await count(coworker)), 59)
  await seed(ipKey, 90, -2)
  await seed(device, 30)
  await seed(coworker, 30, -2)
  assert.equal(await race(one, two, two), 2)
  assert.deepEqual([await count(ipKey), await count(device), await count(coworker)], [2, 30, 2])
  await seed(device, 29)
  assert.equal(await race(one, one, one), 1)
  assert.deepEqual([await count(ipKey), await count(device)], [3, 30])
  await assert.rejects(
    tx(async (t) => {
      assert.equal(await chargeReportBudgets(t, address, two), 0)
      throw Error("fixture rollback")
    }),
    /fixture rollback/
  )
  assert.deepEqual([await count(ipKey), await count(coworker)], [3, 2])
  await read(b)
  assert.deepEqual([await count(ipKey), await count(coworker)], [4, 3])
  console.log(
    "PASS concurrent initialization, last device/IP quota, rollover, rejection and rollback"
  )
  await clear()
}
