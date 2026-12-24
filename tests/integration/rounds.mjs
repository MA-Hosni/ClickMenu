import assert from "node:assert/strict"
import { createRequire } from "node:module"
const load = createRequire(import.meta.url)

export async function checkRounds({ query, post, tables, race, staff, key, context, checkout, resetInfo, failAt }) {
  const { POST: command } = load("../../app/api/dine-in/session/route.ts")
  const { POST: reset } = load("../../app/api/admin/ownership/reset/route.ts")
  const { table, url } = await tables.create("Rounds")
  const tableToken = new URL(url).pathname.split("/").pop()
  assert.equal((await post(context, {})).status, 400)
  assert.equal((await post(context, { tableToken: key() })).status, 404)
  const first = await post(context, { tableToken })
  const cookie = first.headers.get("set-cookie").split(";")[0]
  const read = async (proof = cookie, page = 0) => {
    const response = await post(context, { tableToken, page }, proof)
    assert.equal(response.status, 200)
    assert.match(response.headers.get("cache-control"), /no-store/)
    return response.json()
  }
  let { claim } = await first.json()
  const items = [{ productId: "test-dish", quantity: 1, optionIds: [] }]
  const order = (id = key(), lines = items, proof = cookie) => post(checkout,
    { tableToken, claim, items: lines, notes: "hidden note", customerName: "private guest" }, proof, id)
  const catalog = (await query("SELECT payload FROM restaurant_catalogs")).rows[0].payload
  async function price(amount) {
    const menu = JSON.parse(catalog)
    menu.items[0].price = amount
    await query("UPDATE restaurant_catalogs SET payload=$1", [JSON.stringify(menu)])
  }
  const act = (data, id = key(), proof = cookie) => post(command, { tableToken, claim, ...data }, proof, id)
  const cancel = target => ({ action: "cancel", ...target })
  const request = { action: "request" }
  const billKey = key()
  const statuses = [["rejected",7000],["confirmed",30000],["preparing",8000],["completed",12000],["cancelled",3000],["pending",4000]]
  for (const [status, amount] of statuses) {
    await price(amount)
    const id = key()
    const res = await order(id)
    assert.equal(res.status, 201)
    const receipt = await res.json()
    assert.deepEqual(await (await order(id)).json(), receipt)
    const observed = await read()
    claim = observed.claim
    assert.ok(observed.session.rounds.some(r => r.trackingOrderId === receipt.orderId))
    const target = observed.session.rounds.find(r => r.cancel?.ticket === receipt.orderId).cancel
    if (status === "pending") break
    if (status === "cancelled") {
      const data = cancel(target)
      assert.equal((await act(data, key(), "")).status, 409)
      await failAt("order_item_events", () => act(data), 503)
      assert.deepEqual((await read()).session, observed.session)
      const attempts = await race(() => act(data, id), () => act(data), table.id)
      assert.deepEqual(attempts.map(r => r.status).sort(), [200,409])
      if (attempts[0].ok) {
        assert.equal((await act(data, id)).status, 200)
        assert.equal((await act({...data, revision: "2"}, id)).status, 409)
      }
    } else {
      // Seed future staff transitions only in this disposable database.
      await query("UPDATE dine_in_orders SET status=$1, revision=revision+1 WHERE id=$2", [status, receipt.orderId])
      await query("UPDATE order_item_fulfillments SET state=$1 WHERE line_id IN (SELECT id FROM dine_in_order_items WHERE order_id=$2)",
        [status === "completed" ? "served" : status, receipt.orderId])
      assert.equal((await act(cancel({ ...target, revision: "2" }))).status, 409)
    }
  }
  const viewer = await read("")
  const foreign = (await query("SELECT id FROM dine_in_orders WHERE table_id <> $1 LIMIT 1", [table.id])).rows[0]
  assert.equal((await act(cancel({ ticket: foreign.id, revision: "1" }))).status,409)
  const drift = (await read()).session.rounds[5].cancel
  await query("UPDATE dine_in_orders SET status='confirmed' WHERE id=$1", [drift.ticket])
  assert.equal((await post(context, {tableToken})).status,503)
  await query("UPDATE dine_in_orders SET status='pending' WHERE id=$1", [drift.ticket])
  assert.equal(viewer.state, "other")
  assert.ok(viewer.session.rounds.every(r => !("trackingOrderId" in r)))
  assert.equal(viewer.session.accepted, 50000)
  assert.equal(viewer.session.pending, 4000)
  assert.deepEqual(viewer.session.rounds.map(r => r.status), statuses.map(([s]) => s))
  assert.doesNotMatch(JSON.stringify(viewer), /hidden note|private guest|ticket|claim|digest|credential|participant|tracking|requestHash|cancel":/i)
  assert.equal((await order(key(), items, "")).status, 409)
  assert.equal((await act(request, key(), "")).status, 409)
  const requested = await act(request, billKey)
  assert.equal(requested.status, 200)
  assert.deepEqual(await requested.json(), await (await act(request, billKey)).json())
  assert.equal((await act(request)).status, 200)
  assert.deepEqual((await read("")).session, { ...viewer.session, requested: true })
  assert.equal((await query("SELECT count(*) FROM activity_events WHERE action='customer.request'")).rows[0].count, "1")
  await price(0)
  const variants = [...items, { ...items[0], optionIds: ["test-option"] }]
  const same = key()
  const responses = await race(() => order(same, variants), () => order(same, variants), table.id)
  assert.deepEqual(responses.map(r => r.status).sort(), [200,201])
  assert.equal((await order(same)).status, 409)
  const pair = await race(() => order(), () => order(), table.id)
  assert.ok(pair.every(r => r.status === 201))
  const { session } = await read()
  assert.equal(session.count, 9)
  assert.equal(session.accepted, 50000)
  assert.equal(session.pending, 4600)
  assert.deepEqual(session.rounds[6].items.map(i => i.unit).sort(), [0,600])
  const info = await (await resetInfo(new Request("https://localhost/?tableId=" + table.id, { headers: {cookie: staff} }))).json()
  assert.equal((await tables.list()).find(row => row.id === table.id).billRequested, true)
  const rows = await query("SELECT count(DISTINCT visit_id),count(DISTINCT participant_id) AS slots FROM dine_in_orders WHERE table_id=$1",[table.id])
  assert.deepEqual(rows.rows[0], { count: "1", slots: "1" })
  const { withDatabaseTransaction } = load("../../db/transaction.ts")
  const { sql } = load("drizzle-orm")
  const target = session.rounds[6].cancel
  const confirm = () => withDatabaseTransaction(async tx => {
    await tx.execute(sql`SELECT id FROM restaurant_tables WHERE id=${table.id} FOR UPDATE`)
    await tx.execute(sql`SELECT id FROM table_visits WHERE id=${info.visitId} FOR UPDATE`)
    const updated = await tx.execute(sql`UPDATE dine_in_orders SET status='confirmed', revision=revision+1
      WHERE id=${target.ticket} AND status='pending' RETURNING id`)
    if (!updated.rows.length) return false
    await tx.execute(sql`UPDATE order_item_fulfillments SET state='confirmed',revision=revision+1
      WHERE line_id IN (SELECT id FROM dine_in_order_items WHERE order_id=${target.ticket})`)
    await tx.execute(sql`UPDATE table_visits SET revision=revision+1,bill_revision=bill_revision+1 WHERE id=${info.visitId}`)
    return true
  })
  const [staffWon, customer] = await race(confirm, () => act(cancel(target)), table.id)
  assert.equal(customer.status, staffWon ? 409 : 200)
  const after = (await read()).session
  assert.equal(after.accepted, staffWon ? 50600 : 50000)
  assert.equal(after.pending, 4000)
  assert.equal(Number(after.billRevision), Number(session.billRevision) + 1)
  const retry = key()
  const action = cancel(session.rounds[5].cancel)
  const [one,two] = await race(() => act(action,retry), () => act(action,retry), table.id)
  assert.equal(one.status, 200)
  assert.deepEqual(await one.json(),await two.json())
  assert.equal((await act(cancel(target),retry)).status,409)
  const history = await query(`SELECT f.state, f.quantity, i.quantity AS original,
    count(e.id)::int AS events FROM dine_in_order_items i JOIN order_item_fulfillments f ON f.line_id=i.id
    JOIN order_item_events e ON e.fulfillment_id=f.id WHERE i.order_id=$1 GROUP BY f.id, i.id`, [action.ticket])
  assert.deepEqual(history.rows, [{state:"cancelled",quantity:1,original:1,events:2}])
  for (let i=0; i<2; i++) assert.equal((await order()).status,201)
  const firstPage = (await read("")).session
  const lastPage = (await read("",1)).session
  assert.equal(firstPage.rounds.length,10)
  assert.equal(lastPage.rounds[0].number,11)
  assert.equal(lastPage.count,11)
  assert.equal(lastPage.accepted,firstPage.accepted)
  assert.equal(lastPage.pending,firstPage.pending)
  assert.equal(lastPage.requested,true)
  assert.ok(lastPage.rounds.every(round => !round.cancel))
  // A serialized later insert can still sort ahead. Exercise a real equal-time
  // tie and a backwards clock through the checkout and context handlers.
  const { createDineInOrderService } = load("../../features/orders/order-service.ts")
  const { postgresDineInOrderPersistence } = load("../../features/orders/order-persistence.ts")
  const at = time => createDineInOrderService(postgresDineInOrderPersistence, { now: () => time })
    .submit({ tableToken, items }, key(), async () => {}, { cookie, claim, secure: cookie.startsWith("__Host-") })
  const tieTime = lastPage.rounds[0].time + 1000
  await at(tieTime)
  const before = (await read(cookie, 1)).session.rounds[1]
  const sameTime = await at(before.time)
  const tied = [before.cancel.ticket, sameTime.orderId]
  await at(before.time - 1)
  const moved = await read(cookie, 1)
  assert.equal(moved.claim, claim)
  assert.equal(moved.session.count, 14)
  assert.deepEqual(moved.session.rounds.slice(-2).map(r => r.cancel.ticket), tied.sort())
  assert.ok(moved.session.rounds.find(r => r.cancel.ticket === before.cancel.ticket).number > before.number)
  const shared = await read("", 1)
  assert.ok(shared.session.rounds.every(r => !r.cancel))
  assert.ok(tied.every(id => !JSON.stringify(shared).includes(id)))
  console.log("PASS owner ticket survives equal timestamps and reordered inserts without viewer disclosure")
  const updated = await (await resetInfo(new Request("https://localhost/?tableId=" + table.id, { headers: {cookie: staff} }))).json()
  assert.equal((await post(reset, { ...updated, confirmed: true }, staff)).status, 200)
  assert.equal((await act(action,retry)).status,409)
  assert.equal((await act(request, billKey)).status, 409)
  assert.equal((await order(same, variants)).status, 409)
  assert.equal((await order()).status, 409)
  // Same trusted ingress identity for every phone. Advance only the limiter clock
  // in this isolated fixture so wall-clock minute boundaries cannot affect counts.
  const second = new URL((await tables.create("WiFi")).url).pathname.split("/").pop()
  // Isolate synthetic clock windows from real-time requests after clock restoration.
  const previousHeader = process.env.TRUSTED_CLIENT_IP_HEADER
  process.env.TRUSTED_CLIENT_IP_HEADER = "x-test-ip"
  const clock = Date.now
  const start = Math.ceil(clock() / 600000) * 600000
  let now = start
  Date.now = () => now
  try {
    const join = await post(context, { tableToken: second })
    const proof = join.headers.get("set-cookie").split(";")[0]
    const intent = { tableToken: second, claim: (await join.json()).claim, items }
    for (let tick = 0; tick < 80; tick++) {
      now = start + tick * 15000
      if (tick === 30) assert.equal((await post(checkout, intent, proof)).status, 201)
      const phones = Array.from({ length: tick < 20 ? 20 : tick < 76 ? 24 : 80 }, (_, i) => i)
      await Promise.all(phones.map(async i => {
        const otherTable = i % 2 === 1
        const response = await post(context, { tableToken: otherTable ? second : tableToken },
          i === 1 ? proof : "")
        assert.equal(response.status, 200)
        const data = await response.json()
        if (!otherTable) assert.equal(data.state, "unowned")
        else if (tick >= 30) assert.equal(data.state, i === 1 ? "owner" : "other")
        else assert.equal(data.state, "available")
      }))
    }
    now = start + 1200000
    for (let n = 0; n < 120; n++)
      assert.equal((await post(context, { tableToken: n % 2 ? key() : "bad" })).status, 404)
    const blocked = await post(context, { tableToken: key() })
    assert.equal(blocked.status, 429)
    assert.equal(blocked.headers.get("retry-after"), "600")
    assert.equal((await post(context, { tableToken: second }, proof)).status, 200)
    for (let n = 122; n < 480; n++) assert.equal((await post(context, {})).status, 400)
    const excess = await post(context, { tableToken: second })
    assert.equal(excess.status, 429)
    assert.equal(excess.headers.get("retry-after"), "60")
  } finally {
    Date.now = clock
    process.env.TRUSTED_CLIENT_IP_HEADER = previousHeader
  }
  await query("UPDATE restaurant_catalogs SET payload=$1", [catalog])
  console.log("PASS owner rounds, replay, shared redaction, mixed bill, cancellation, bill request and revocation")
}
