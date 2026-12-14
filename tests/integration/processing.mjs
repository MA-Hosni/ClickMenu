import assert from "node:assert/strict"
import { createRequire } from "node:module"
const load = createRequire(import.meta.url)

export async function checkProcessing({query, post, tables, race, staff, counter, key, context, checkout, resetInfo, failAt}) {
  const { POST: processOrder } = load("../../app/api/admin/operations/route.ts")
  const { POST: owner } = load("../../app/api/dine-in/session/route.ts")
  const { POST: reset } = load("../../app/api/admin/ownership/reset/route.ts")
  const { getDineInOrderDashboardSummary } = load("../../features/orders/order-dashboard-summary-store.ts")
  const { listDineInOrderSummaries } = load("../../features/orders/order-list-store.ts")
  const { readCatalog, saveCatalog, reviewCatalogPrices } = load("../../features/catalog/catalog-store.ts")
  const { table, url } = await tables.create("Kitchen")
  const tableToken = new URL(url).pathname.split("/").pop()
  const initial = await post(context, {tableToken})
  const cookie = initial.headers.get("set-cookie").split(";")[0]
  let {claim} = await initial.json()
  const read = async () => (await post(context, {tableToken}, cookie)).json()
  const product = "test-dish"
  const items = [[], ["test-option"]].map(optionIds => ({productId: product, quantity: 2, optionIds}))
  const order = () => post(checkout, {tableToken, claim, items}, cookie)
  const submit = async () => {
    const result = await order()
    assert.equal(result.status, 201)
    return (await result.json()).orderId
  }
  const action = (ticket, status, revision = 1, reason) => ({ticket, status, expectedRevision: String(revision), reason})
  const staffPost = (body, id) => post(processOrder, body, staff, id)
  const move = (...args) => staffPost(action(...args))
  const count = async name => Number((await query("SELECT count(*) FROM " + name)).rows[0].count)
  const original = globalThis.fetch
  const messages = []
  process.env.REALTIME_ENABLED = "true"
  globalThis.fetch = async (_, options) => {
    messages.push(...[JSON.parse(options.body)].flat())
    return new Response(null, {status: 201})
  }
  try {
    const { staffHandler } = load("../../features/admin/auth/management.ts")
    assert.equal((await post(staffHandler("grant"), { audience: "staff" }, cookie)).status, 401)
    const first = await submit()
    claim = (await read()).claim
    const reject = action(first, "rejected")
    assert.equal((await post(processOrder, reject, cookie)).status, 401)
    process.env.CLICKMENU_V2_ENABLED = "false"
    assert.equal((await staffPost(reject)).status, 404)
    process.env.CLICKMENU_V2_ENABLED = "true"
    assert.equal((await staffPost(reject)).status, 200)
    assert.equal((await read()).claim, claim)
    const ticket = await submit()
    const list = await listDineInOrderSummaries({limit:25,scope:"all",status:"pending",query:null,fromDate:null,toDate:null,cursor:null})
    const current = list.orders.find(o => o.orderId === ticket)
    assert.equal(current.session, true)
    assert.equal(current.locked, false)
    assert.equal(current.revision, 1)
    const total = current.totalMillimes
    assert.ok(total > 0)
    assert.equal((await read()).session.pending, total)
    assert.equal((await move(ticket, "completed")).status, 409)
    assert.equal((await move(ticket, "cancelled", 1, " ")).status, 400)
    assert.equal((await staffPost({...reject, quantity:1})).status, 400)
    const before = await read()
    const snapshot = async () => {
      const counts = []
      for (const table of ["activity_events","command_receipts","order_item_events","realtime_outbox"]) counts.push(await count(table))
      return counts
    }
    const counts = await snapshot()
    const sent = messages.length
    for (const name of ["order_item_events","realtime_outbox","command_receipts","activity_events"]) {
      await failAt(name, () => move(ticket,"confirmed"), 503)
      assert.deepEqual(await read(), before)
      assert.deepEqual(await snapshot(), counts)
      assert.equal(messages.length, sent)
    }
    const id = key()
    const accept = () => staffPost(action(ticket, "confirmed"), id)
    const raceStatus = async (a,b,target = table.id) => (await race(a,b,target)).map(r => r.status).sort()
    assert.deepEqual(await raceStatus(accept, accept), [200,200])
    assert.equal((await accept()).status, 200)
    assert.equal((await staffPost(action(ticket, "rejected"), id)).status, 409)
    assert.equal((await move(ticket,"preparing")).status, 409)
    assert.equal((await read()).session.accepted, total)
    assert.equal((await move(ticket,"preparing",2)).status, 200)
    assert.equal((await read()).session.accepted, total)
    assert.equal((await move(ticket,"completed",3)).status, 200)
    assert.equal((await read()).session.accepted, total)
    const groups = await query(`SELECT f.state,f.quantity,count(e.id)::int events FROM order_item_fulfillments f
      JOIN dine_in_order_items i ON i.id=f.line_id JOIN order_item_events e ON e.fulfillment_id=f.id
      WHERE i.order_id=$1 GROUP BY f.id`,[ticket])
    assert.deepEqual(groups.rows, Array(2).fill({state:"served",quantity:2,events:4}))
    assert.equal((await move(ticket,"cancelled",4,"  returned  ")).status, 200)
    assert.equal((await read()).session.accepted, 0)
    assert.equal(await count("activity_events WHERE reason='returned'"),1)
    assert.equal(await count("order_item_events WHERE reason='returned'"),2)
    assert.equal((await post(owner,{tableToken,claim,action:"request"},cookie)).status,200)
    assert.ok((await getDineInOrderDashboardSummary()).billRequests.includes("Kitchen"))
    for (const target of ["confirmed","rejected","customer"]) {
      const t = await submit()
      const compete = () => target === "customer" ? post(owner,{tableToken,claim,action:"cancel",ticket:t,revision:"1"},cookie) : post(processOrder,action(t,target),counter)
      assert.deepEqual(await raceStatus(() => move(t,"confirmed"), compete), [200,409])
    }
    const t = await submit()
    assert.equal((await move(t,"confirmed")).status,200)
    assert.equal((await move(t,"preparing",2)).status,200)
    assert.deepEqual(await raceStatus(() => move(t,"completed",3), () => move(t,"cancelled",3,"mistake")), [200,409])
    const previous = await readCatalog()
    const change = {product,available:false,expectedRevision:String(previous.revision)}
    const [sold,attempt] = await race(() => staffPost(change), order, "catalog")
    assert.equal(sold.status,200)
    assert.ok([201,409].includes(attempt.status))
    await assert.rejects(saveCatalog(previous), {status:409})
    const soldOut = await readCatalog()
    assert.deepEqual(soldOut,{...previous,revision:previous.revision+1,
      items:previous.items.map(i=>i.id===product?{...i,available:false}:i)})
    await reviewCatalogPrices(soldOut.revision,"test")
    assert.equal((await order()).status,400)
    assert.equal((await staffPost({...change,available:true})).status,409)
    assert.equal((await staffPost({...change,available:true,expectedRevision:String(soldOut.revision)})).status,200)
    await reviewCatalogPrices(soldOut.revision+1,"test")
    const latest = await readCatalog()
    const edited = {...latest,settings:{...latest.settings,tagline:"Evening menu"}}
    const [toggle,edit] = await race(
      () => staffPost({...change,expectedRevision:String(latest.revision)}),
      () => saveCatalog(edited).then(() => 200, err => err.status), "catalog")
    assert.deepEqual([toggle.status,edit].sort(),[200,409])
    const saved = await readCatalog()
    assert.equal(saved.settings.tagline, edit === 200 ? "Evening menu" : latest.settings.tagline)
    assert.equal(saved.items.find(i => i.id === product).available, edit === 200)
    if (toggle.ok) assert.equal((await staffPost({...change,available:true,expectedRevision:String(saved.revision)})).status,200)
    await reviewCatalogPrices((await readCatalog()).revision,"test")
    const operational = messages.filter(m=>m.name==="operations.changed")
    assert.ok(operational.some(m=>m.data.aggregateId==="catalog"))
    assert.ok(operational.length>=12)
    for (const m of operational) assert.deepEqual(Object.keys(m.data).sort(),["aggregateId","id","type","version"])
    globalThis.fetch = async () => new Response(null, {status:429})
    const paid = await submit()
    assert.equal((await move(paid,"confirmed")).status,200)
    assert.ok(await count("realtime_outbox WHERE delivered_at IS NULL")>0)
    const info = await (await resetInfo(new Request("https://localhost/?tableId="+table.id,{headers:{cookie:staff}}))).json()
    const [resetResult,prep] = await race(() => post(reset,{...info,confirmed:true},staff),()=>move(paid,"preparing",2),table.id)
    assert.ok([200,409].includes(resetResult.status))
    assert.equal(prep.status,200)
    assert.equal((await move(paid,"completed",3)).status,200)
    await query("BEGIN")
    await query(`INSERT INTO payments(id,created_at,amount_millimes,device_id,command_id,visit_id,bill_revision,item_count,method)
      SELECT 'fixture',1,total_millimes,'pos','fixture',visit_id,1,2,'cash' FROM dine_in_orders WHERE id=$1`,[paid])
    await query(`INSERT INTO payment_items(id,created_at,visit_id,payment_id,line_id,quantity,unit_millimes,total_millimes,snapshot)
      SELECT id,1,visit_id,'fixture',id,quantity,unit_price_millimes,line_subtotal_millimes,'{}' FROM dine_in_order_items WHERE order_id=$1`,[paid])
    await query("COMMIT")
    assert.equal((await move(paid,"cancelled",4,"invalid")).status,409)
    const history = await listDineInOrderSummaries({limit:25,scope:"all",status:"completed",query:null,fromDate:null,toDate:null,cursor:null})
    assert.equal(history.orders.find(row => row.orderId === paid).locked, true)
    await query("UPDATE table_visits SET state='closed',ordering_gate='locked',closed_at=created_at+1 WHERE id=$1",[info.visitId])
    assert.equal((await accept()).status,409)
    console.log("PASS M04 lifecycle, locked races, rollback, shared bill, availability, mocked outbox and paid protection")
    return accept
  } finally {
    globalThis.fetch = original
    process.env.REALTIME_ENABLED = "false"
  }
}
