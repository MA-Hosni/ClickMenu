import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import pg from "pg"

const load = createRequire(import.meta.url)
const { appendHistory, receiptPage } = load("../../features/admin/financial-history.ts")
const settings = load("../../app/api/admin/settings/ordering/route.ts")
const overview = load("../../app/api/admin/tables/overview/route.ts")
const history = load("../../app/api/admin/history/route.ts")
const routes = [overview, history, settings]

export function get(route, cookie, params = {}) {
  return route.GET(new Request("https://localhost/?" + new URLSearchParams(params), { headers: { cookie } }))
}

async function read(route, staff, params) {
  const response = await get(route, staff, params)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get("cache-control"), "private, no-store")
  return response.json()
}

export async function checkSettings({ query, staff, counter, key, post, observe, send }) {
  const change = (enabled, revision, id = key(), cookie = staff) =>
    post(settings.POST, { enabled, expectedRevision: String(revision) }, cookie, id)
  for (const route of routes) assert.equal((await get(route, "")).status, 401)
  assert.equal((await change(true, 1, key(), "")).status, 401)
  assert.equal((await post(settings.POST, { enabled: true, expectedRevision: "1", mode: "open" }, staff)).status, 400)
  const state = () => read(settings, staff)
  assert.deepEqual(await state(), { revision: "0", savedEnabled: false, effectiveEnabled: false })
  const phone = await observe()
  assert.equal(phone.orderingEnabled, false)
  assert.equal("savedEnabled" in phone, false)
  assert.equal((await send(phone)).status, 503)
  for (const body of [{ enabled: true }, { enabled: true, expectedRevision: "01" }]) {
    const invalid = await post(settings.POST, body, staff)
    assert.equal(invalid.status, 400)
    assert.equal((await invalid.json()).error, "invalid_request")
  }
  const missing = await change(true, 1)
  assert.equal(missing.status, 409)
  assert.equal((await missing.json()).error, "stale_revision")
  const snapshot = async () => (await query("SELECT * FROM restaurant_settings")).rows
  assert.deepEqual(await snapshot(), [])
  const init = readFileSync("scripts/initialize-restaurant-settings.sql", "utf8")
  assert.equal((await change(true, 0, key(), "")).status, 401)
  const attempts = await Promise.all([change(false, 0), change(false, 0, key(), counter)])
  assert.deepEqual(attempts.map(r => r.status).sort(), [200, 409])
  assert.equal((await change(true, 0)).status, 409)
  assert.equal((await query(init)).rowCount, 0)
  assert.deepEqual(await snapshot(), [{ id: 1, revision: "1", mode: "closed", timezone: "Africa/Tunis",
    thresholds: {}, assistance_policy: {}, limits: {} }])
  assert.equal((await send(phone)).status, 503)
  const unknown = { tableToken: key() }
  const disabled = await send(phone, unknown)
  assert.equal(disabled.status, 503)
  assert.equal((await disabled.json()).code, "ordering_disabled")
  await query(`UPDATE restaurant_settings SET thresholds='{"a":1}', assistance_policy='{"b":2}', limits='{"c":3}'`)
  const [before] = await snapshot()
  const keys = [key(), key()]
  const results = await Promise.all([change(true, 1, keys[0]), change(true, 1, keys[1], counter)])
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409])
  const winner = results.findIndex(r => r.ok)
  const replay = () => change(true, 1, keys[winner])
  assert.deepEqual(await (await replay()).json(), await results[winner].json())
  assert.equal((await change(false, 1, keys[winner])).status, 409)
  const stale = await change(false, 1)
  assert.equal(stale.status, 409)
  assert.equal((await stale.json()).error, "stale_revision")
  const unavailable = await send(phone, unknown)
  assert.equal(unavailable.status, 404)
  assert.equal((await unavailable.json()).code, "table_unavailable")
  assert.equal((await query(init)).rowCount, 0)
  assert.deepEqual(await snapshot(), [{ ...before, mode: "open", revision: "2" }])
  assert.equal((await query("SELECT * FROM activity_events WHERE action='staff.ordering'")).rowCount, 2)
  assert.deepEqual(await state(), { revision: "2", savedEnabled: true, effectiveEnabled: true })
  assert.equal((await observe()).orderingEnabled, true)
  console.log("PASS default pause, concurrent admin initialization, switch CAS and replay")
  return {
    change, state,
    async expired() {
      for (const route of routes) assert.equal((await get(route, staff)).status, 401)
      assert.equal((await replay()).status, 401)
    },
  }
}

export async function checkSummary(staff, tableId, detail) {
  const page = await read(overview, staff, {limit: 50})
  const table = page.tables.find(row => row.tableId === tableId)
  assert.ok(table)
  assert.equal(table.occupied, !!detail)
  assert.equal(table.visitId, detail?.visitId ?? null)
  for (const field of ["accepted","pending","count","unfinished","requested"])
    assert.equal(table[field], detail?.[field] ?? (field === "requested" ? false : 0))
  if (detail) {
    assert.equal(table.generation, detail.generation)
    assert.equal(table.revision, detail.expectedRevision)
    assert.equal(table.billRevision, detail.billRevision)
    assert.ok(table.startedAt <= page.serverTime)
  }
  assert.doesNotMatch(JSON.stringify(page), /token|digest|cipher|password|notes|reason/i)
}

export async function checkLists({ query, staff, tableId, detail, tables }) {
  const readOverview = async limit => {
    // Count actual driver calls including transaction boundaries and staff checks.
    const original = pg.Client.prototype.query
    let statements = 0
    try {
      pg.Client.prototype.query = function (...args) {
        statements++
        return original.apply(this, args)
      }
      const page = await read(overview, staff, {limit})
      assert.equal(page.tables.length, limit)
      return statements
    } finally { pg.Client.prototype.query = original }
  }
  const small = await readOverview(1)
  await query(`INSERT INTO restaurant_tables(id,label,qr_status,created_at,updated_at)
    SELECT gen_random_uuid(),'Archived '||n,'deleted',1,1 FROM generate_series(1,50) n`)
  const large = await readOverview(50)
  assert.equal(small, 5)
  assert.equal(large, small)
  console.log("PASS overview SQL statements including BEGIN, staff checks and COMMIT:", small, "for 1 row,", large, "for 50 rows")
  const first = await read(overview, staff, {limit: 50})
  const service = await read(overview, staff, {limit:50, service:1})
  assert.deepEqual(service.tables.map(row => row.tableId), (await query(
    "SELECT id FROM restaurant_tables t WHERE qr_status='active' OR EXISTS (SELECT 1 FROM visit_tables WHERE table_id=t.id AND released_at IS NULL) ORDER BY id LIMIT 50"
  )).rows.map(row => row.id))
  const more = await read(overview, staff, {limit: 50, cursor: first.nextCursor})
  const all = [...first.tables,...more.tables].map(row=>row.tableId)
  assert.deepEqual(all, (await query("SELECT id FROM restaurant_tables ORDER BY id")).rows.map(row=>row.id))
  assert.equal(more.nextCursor, null)
  const end = Buffer.from(JSON.stringify(["tables",all.at(-1),0])).toString("base64url")
  assert.deepEqual((await read(overview,staff,{cursor:end})).tables,[])
  for (const params of [{limit:0},{limit:51},{cursor:"bad"},{extra:1}])
    assert.equal((await get(overview, staff, params)).status, 400)
  await tables.update(tableId, { label: "Renamed 5" })
  const range = {from:"2000-01-01",to:"2099-12-31", tableId}
  const { sessions } = appendHistory(await read(history, staff, range))
  assert.equal(new Set(sessions.map(s=>s.visitId)).size, sessions.length)
  assert.deepEqual([...new Set(sessions.map(s=>s.outcome))].sort(), ["paid","unpaid","zero"])
  assert.ok(sessions.some(s=>s.method==="card" && s.finalAmount>0 && s.collected===0))
  for (const row of sessions) {
    assert.equal(row.label, "5")
    assert.ok(!("reason" in row))
    const full = receiptPage(await detail(row.visitId), row.visitId, 0)
    for (const key of Object.keys(row)) assert.equal(row[key],full[key],key)
    if (row.outcome !== "paid") assert.equal(row.collected, 0)
  }
  for (const outcome of ["paid","unpaid","zero"]) {
    const result = await read(history,staff,{...range,outcome})
    assert.deepEqual(result.sessions,sessions.filter(s=>s.outcome===outcome))
  }
  const ids = sessions.filter(s=>s.outcome==="zero").slice(0,3).map(()=>crypto.randomUUID())
  assert.equal(ids.length,3)
  // Place only disposable, payment-free fixtures at an exact Tunis midnight and one ms before.
  const midnight = Date.parse("2025-12-01T23:00:00Z")
  // Legacy fixtures have no settlement. Never rewrite the time on an immutable V3 close.
  for (const id of ids) {
    const at = id===ids[2] ? midnight-1 : midnight
    await query("INSERT INTO table_visits(id,created_at,last_activity_at,state,closed_at,ordering_gate) VALUES ($1,1,1,'closed',$2,'locked')",[id,at])
    await query("INSERT INTO visit_tables(id,created_at,visit_id,table_id,generation,assigned_at,released_at) VALUES ($1,1,$1,$2,$3,1,$4)",[id,tableId,10000+ids.indexOf(id),at])
    await query("INSERT INTO visit_participants(id,created_at,visit_id,assignment_id,guest_number) VALUES ($1,1,$1,$1,1)",[id])
    await query(`INSERT INTO dine_in_orders(id,visit_id,assignment_id,participant_id,origin,status,tracking_token_hash,idempotency_key_hash,request_hash,
      table_id,table_label_snapshot,subtotal_millimes,total_millimes,created_at,updated_at)
      VALUES ($1,$1,$1,$1,'guest','rejected',repeat(md5($1),2),repeat(md5($1),2),repeat('d',64),$2,'5',0,0,1,1)`,[id,tableId])
  }
  const day = {from:"2025-12-02",to:"2025-12-02",tableId,limit:1}
  const a = await read(history,staff,day)
  const b = await read(history,staff,{...day,cursor:a.nextCursor})
  assert.deepEqual([a.sessions[0].visitId,b.sessions[0].visitId],ids.slice(0,2).sort().reverse())
  assert.equal(b.nextCursor,null)
  const prior = await read(history,staff,{tableId,from:"2025-12-01",to:"2025-12-01"})
  assert.deepEqual(prior.sessions.map(s=>s.visitId),[ids[2]])
  const { staffRead } = load("../../app/api/admin/staff-read.ts")
  const { closedHistory } = load("../../features/admin/operations/history.ts")
  for (const instant of [midnight - 1, midnight, midnight + 1]) {
    // Keep session authorization on real time. Only the history read sees the fixture clock.
    const now = Date.now
    const GET = staffRead(async (tx, params) => {
      try {
        Date.now = () => instant
        return await closedHistory(tx, params)
      } finally { Date.now = now }
    })
    for (const period of ["today", "yesterday"]) {
      const result = await read({ GET }, staff, { period, tableId })
      assert.equal(Date.now, now)
      const expected = await query(`SELECT ((to_timestamp($1::double precision / 1000)
        AT TIME ZONE 'Africa/Tunis')::date - $2::int)::text AS day`, [instant, period === "today" ? 0 : 1])
      assert.equal(result.from, expected.rows[0].day)
      assert.equal(result.to, result.from)
      const visits = result.from === day.from ? ids.slice(0, 2).sort().reverse()
        : result.from === "2025-12-01" ? [ids[2]] : []
      assert.deepEqual(result.sessions.map(s => s.visitId), visits)
    }
  }
  for (const params of [{from:"2025-02-29"},{from:"2025-12-03"},{period:"today"},{outcome:"other"},
    {limit:51},{tableId:"bad"},{cursor:first.nextCursor},{cursor:a.nextCursor,outcome:"paid"},
    {cursor:a.nextCursor,tableId:all.find(id=>id!==tableId)},{cursor:a.nextCursor,to:"2025-12-03"}])
    assert.equal((await get(history,staff,{...day,...params})).status,400)
  assert.equal((await get(history,staff,{from:"2025-01-01"})).status,400)
  assert.deepEqual((await read(history,staff,{from:"2020-01-01",to:"2020-01-01"})).sessions,[])
  console.log("PASS history including reversal, unpaid, rename, Tunis midnight, ties and filter isolation")
}

export async function checkSwitchRaces({ control, query, staff, post, tables, checkout, context, key, failAt }) {
  const { table, url } = await tables.create("Switch")
  const tableToken = new URL(url).pathname.split("/").pop()
  const menu = await load("../../features/catalog/catalog-store.ts").readCatalog()
  const items = [{ productId: menu.items[0].id, quantity: 1, optionIds: [] }]
  const scan = await post(context, {tableToken})
  const cookie = scan.headers.get("set-cookie").split(";")[0]
  const claim = (await scan.json()).claim
  const submit = (proof, id = key()) => post(checkout, { tableToken, claim: proof, items }, cookie, id)
  const current = async () => (await post(context, {tableToken}, cookie)).json()
  const { change, state } = control
  const baseline = async () => (await query(`SELECT revision, mode,
    (SELECT count(*) FROM command_receipts) AS receipts,
    (SELECT count(*) FROM activity_events) AS activity,
    (SELECT count(*) FROM realtime_outbox) AS events FROM restaurant_settings`)).rows
  const before = await baseline()
  const next = load("next/server")
  const after = next.after
  const callbacks = []
  try {
    next.after = callback => callbacks.push(callback)
    process.env.REALTIME_ENABLED = "true"
    for (const stage of ["realtime_outbox","command_receipts","activity_events"]) {
      await failAt(stage, () => change(false, 2), 503)
      assert.deepEqual(await baseline(),before)
    }
    assert.equal(callbacks.length,0)
    assert.equal((await change(false, 2)).status,200)
    assert.equal(callbacks.length,1)
    const event = await query("SELECT event_type,version FROM realtime_outbox WHERE aggregate_id='ordering'")
    assert.deepEqual(event.rows,[{event_type:"operations.changed",version:"3"}])
  } finally {
    next.after = after
    process.env.REALTIME_ENABLED = "false"
  }
  assert.equal((await change(true,3)).status,200)

  // The first backend has acquired its settings lock when it reaches the
  // fixture's blocker. The second must then queue behind that first backend.
  async function ordered(first, second, block) {
    await query("BEGIN")
    const waitFor = async count => {
      const end = Date.now()+5000
      for (;;) {
        await query("SELECT pg_stat_clear_snapshot()")
        const waiting = await query(`SELECT pid FROM pg_stat_activity WHERE datname=current_database()
          AND pid<>pg_backend_pid() AND wait_event_type='Lock'`)
        if (waiting.rowCount >= count) return
        assert.ok(Date.now()<end,"expected independent blocked backends")
        await new Promise(resolve=>setTimeout(resolve,10))
      }
    }
    let a,b
    try {
      await block()
      a = first()
      await waitFor(1)
      b = second()
      await waitFor(2)
    } finally { await query("COMMIT") }
    return Promise.all([a,b])
  }

  const id = key()
  const [created, disabled] = await ordered(() => submit(claim,id), () => change(false,4),
    () => query("SELECT id FROM restaurant_tables WHERE id=$1 FOR UPDATE",[table.id]))
  assert.equal(created.status,201)
  assert.equal(disabled.status,200)
  const receipt = await created.json()
  const owner = await current()
  assert.equal(owner.orderingEnabled,false)
  const track = load("../../app/api/dine-in/orders/[id]/tracking/route.ts").GET
  const tracked = await track(new Request("https://localhost/", {
    headers: { authorization: "Bearer " + receipt.trackingToken },
  }), { params: Promise.resolve({ id: receipt.orderId }) })
  assert.equal(tracked.status,200)
  assert.equal((await tracked.json()).status,"pending")
  assert.equal((await submit(owner.claim)).status,503)
  assert.deepEqual(await (await submit(claim,id)).json(),receipt)
  assert.equal((await change(true,5)).status,200)
  const second = await submit(owner.claim)
  assert.equal(second.status,201)
  const ticket = (await second.json()).orderId
  const [off, refused] = await ordered(() => change(false,6), () => submit(owner.claim),
    () => query("LOCK TABLE activity_events IN SHARE MODE"))
  assert.equal(off.status,200)
  assert.equal(refused.status,503)
  assert.equal((await refused.json()).code,"ordering_disabled")
  assert.equal((await current()).session.count,2)
  assert.equal((await state()).revision,"7")
  // Continue serving the visit while new orders are paused.
  assert.equal((await state()).effectiveEnabled, false)
  const command = load("../../app/api/dine-in/session/route.ts").POST
  const act = fields => post(command,{tableToken,claim:owner.claim,...fields},cookie)
  assert.equal((await act({action:"request"})).status,200)
  assert.equal((await act({action:"cancel",ticket:receipt.orderId,revision:"1"})).status,200)
  const processTicket = load("../../app/api/admin/operations/route.ts").POST
  for (const [index,status] of ["confirmed","preparing","completed"].entries())
    assert.equal((await post(processTicket,{ticket,status,expectedRevision:String(index+1)},staff)).status,200)
  const reset = load("../../app/api/admin/ownership/reset/route.ts")
  const resetView = await get(reset,staff,{tableId:table.id})
  assert.equal(resetView.status,200)
  assert.equal(resetView.headers.get("cache-control"),"no-store")
  const info = await resetView.json()
  assert.equal((await post(reset.POST,{...info,confirmed:true},staff)).status,200)
  const fresh = await post(context,{tableToken})
  const reclaim = await fresh.json()
  assert.equal(reclaim.state,"unowned")
  assert.equal((await post(checkout,{tableToken,claim:reclaim.claim,items},fresh.headers.get("set-cookie").split(";")[0])).status,503)
  const settlement = load("../../app/api/admin/settlement/route.ts")
  const review = await read(settlement,staff,{tableId:table.id})
  assert.equal(review.outstanding,menu.items[0].price)
  assert.equal((await post(settlement.POST,{tableId:table.id,visitId:review.visitId,generation:review.generation,
    expectedRevision:review.expectedRevision,billRevision:review.billRevision,confirmed:true,amount:review.outstanding,
    outcome:"paid",method:"cash"},staff)).status,200)
  assert.equal((await current()).state,"available")
  const past = await read(history,staff,{tableId:table.id,from:"2000-01-01",to:"2099-12-31"})
  assert.ok(past.sessions.some(row => row.visitId===review.visitId && row.outcome==="paid"))
  assert.equal((await state()).savedEnabled,false)
  console.log("PASS both switch races, recovery, staff outbox, rollback, blocked reclaim and continued service")
}
