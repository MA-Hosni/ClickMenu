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
  assert.equal((await read("",1)).session.rounds[0].number,11)
  const updated = await (await resetInfo(new Request("https://localhost/?tableId=" + table.id, { headers: {cookie: staff} }))).json()
  assert.equal((await post(reset, { ...updated, confirmed: true }, staff)).status, 200)
  assert.equal((await act(action,retry)).status,409)
  assert.equal((await act(request, billKey)).status, 409)
  assert.equal((await order(same, variants)).status, 409)
  assert.equal((await order()).status, 409)
  await query("UPDATE restaurant_catalogs SET payload=$1", [catalog])
  console.log("PASS owner rounds, replay, shared redaction, mixed bill, cancellation, bill request and revocation")
}
