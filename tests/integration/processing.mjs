import assert from "node:assert/strict"
import { createRequire } from "node:module"
const load = createRequire(import.meta.url)

export async function checkProcessing({query, post: send, tables, race, staff, counter, key, context, checkout, resetInfo, failAt}) {
  const next = load("next/server")
  const originalAfter = next.after
  const scheduled = []
  const drain = async () => {
    for (const work of scheduled.splice(0)) await work()
  }
  const post = async (...args) => {
    const response = await send(...args)
    await drain()
    return response
  }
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
    next.after = callback => scheduled.push(callback)
    const { staffHandler } = load("../../features/admin/auth/management.ts")
    assert.equal((await post(staffHandler("grant"), { audience: "staff" }, cookie)).status, 401)
    for (const [body, status, code, type = "application/json", origin = "https://localhost"] of [
      ["{",400,"invalid_request"], ["{}",400,"invalid_request"], ["x".repeat(8193),413,"body_too_large"],
      ["{}",415,"unsupported_media_type","text/plain"], ["{}",403,"forbidden","application/json","https://other.invalid"],
    ]) {
      const response = await processOrder(new Request("https://localhost", {
        method:"POST", body, headers:{origin,"content-type":type,cookie:staff},
      }))
      assert.equal(response.status,status)
      assert.deepEqual(await response.json(),{error:code})
    }
    // Isolate synthetic clock windows from real-time requests after clock restoration.
    const previousHeader = process.env.TRUSTED_CLIENT_IP_HEADER
    process.env.TRUSTED_CLIENT_IP_HEADER = "x-test-ip"
    const clock = Date.now
    try {
      Date.now = () => 600000
      for (let i = 0; i < 200; i++) assert.equal((await staffPost({})).status,400)
      const limited = await staffPost({})
      assert.equal(limited.status,429)
      assert.equal(limited.headers.get("retry-after"),"600")
      assert.deepEqual(await limited.json(),{error:"rate_limited"})
    } finally {
      Date.now = clock
      process.env.TRUSTED_CLIENT_IP_HEADER = previousHeader
    }
    const first = await submit()
    const bill = async () => Number((await read()).session.billRevision)
    const initialBill = await bill()
    claim = (await read()).claim
    const reject = action(first, "rejected")
    const unauthorized = await post(processOrder, reject, cookie)
    assert.equal(unauthorized.status,401)
    assert.deepEqual(await unauthorized.json(),{error:"authentication_required"})
    // Only the framework's post-response callback may contact the transport.
    const deferred = async (command, fail) => {
      const publish = globalThis.fetch
      const gate = Promise.withResolvers()
      const started = Promise.withResolvers()
      let contacted = false
      globalThis.fetch = async (...args) => {
        contacted = true
        started.resolve()
        await gate.promise
        if (fail) throw new Error("offline")
        return publish(...args)
      }
      try {
        const response = await Promise.race([command(), started.promise])
        assert.ok(response, "published before response")
        assert.equal(response.status,200)
        assert.equal(contacted,false)
        assert.equal(scheduled.length,1)
        const delivery = drain()
        await Promise.race([started.promise, delivery])
        gate.resolve()
        await delivery
        assert.equal(contacted,true)
      } finally {
        gate.resolve()
        globalThis.fetch = publish
      }
    }
    await deferred(() => send(processOrder,reject,staff),false)
    assert.equal(await bill(),initialBill+1)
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
    const pendingBill = await bill()
    assert.equal((await move(ticket, "completed")).status, 409)
    assert.equal((await move(ticket, "cancelled", 1, " ")).status, 400)
    assert.equal((await staffPost({...reject, quantity:1})).status, 400)
    assert.equal((await move(ticket,"confirmed",1,"forbidden")).status,400)
    assert.equal((await move(ticket,"cancelled")).status,400)
    assert.equal(await bill(),pendingBill)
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
      assert.equal(await bill(),pendingBill)
      assert.deepEqual(await read(), before)
      assert.deepEqual(await snapshot(), counts)
      assert.equal(messages.length, sent)
    }
    const id = key()
    const accept = () => staffPost(action(ticket, "confirmed"), id)
    const raceStatus = async (a,b,target = table.id) => (await race(a,b,target)).map(r => r.status).sort()
    assert.deepEqual(await raceStatus(accept, accept), [200,200])
    assert.equal(await bill(),pendingBill+1)
    assert.equal((await accept()).status, 200)
    assert.equal(await bill(),pendingBill+1)
    assert.equal((await staffPost(action(ticket, "rejected"), id)).status, 409)
    assert.equal((await move(ticket,"preparing")).status, 409)
    assert.equal((await read()).session.accepted, total)
    assert.equal((await move(ticket,"preparing",2)).status, 200)
    assert.equal((await read()).session.accepted, total)
    assert.equal(await bill(),pendingBill+2)
    assert.equal((await move(ticket,"completed",3)).status, 200)
    assert.equal((await read()).session.accepted, total)
    assert.equal(await bill(),pendingBill+3)
    const groups = await query(`SELECT f.state,f.quantity,count(e.id)::int events FROM order_item_fulfillments f
      JOIN dine_in_order_items i ON i.id=f.line_id JOIN order_item_events e ON e.fulfillment_id=f.id
      WHERE i.order_id=$1 GROUP BY f.id`,[ticket])
    assert.deepEqual(groups.rows, Array(2).fill({state:"served",quantity:2,events:4}))
    assert.equal((await move(ticket,"cancelled",4,"  returned  ")).status, 200)
    assert.equal(await bill(),pendingBill+4)
    assert.equal((await read()).session.accepted, 0)
    const cancelled = await listDineInOrderSummaries({limit:25,scope:"all",status:"cancelled",query:null,fromDate:null,toDate:null,cursor:null})
    assert.equal(cancelled.orders.find(row => row.orderId === ticket).cancelReason, "returned")
    assert.equal(await count("activity_events WHERE reason='returned'"),1)
    assert.equal(await count("order_item_events WHERE reason='returned'"),2)
    await deferred(() => send(owner,{tableToken,claim,action:"request"},cookie),true)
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
    const review = await reviewCatalogPrices(previous.revision, "staff-review")
    const provenance = async () => (await query("SELECT * FROM admin_audit_events WHERE action='catalog_prices_reviewed' ORDER BY id")).rows
    const approvals = await provenance()
    assert.ok(approvals.some(row => row.actor === "staff-review"))
    const catalogRow = async () => (await query("SELECT * FROM restaurant_catalogs WHERE id=1")).rows[0]
    const reviewed = await catalogRow()
    const historyLines = async () => (await query("SELECT * FROM dine_in_order_items WHERE order_id=$1 ORDER BY id",[ticket])).rows
    const originalLines = await historyLines()
    await failAt("activity_events", () => staffPost(change), 503)
    assert.deepEqual(await catalogRow(), reviewed)
    assert.equal((await staffPost({...change,priceReviewedAt:1})).status,400)
    const toggleKey = key()
    const [sold,attempt] = await race(() => staffPost(change, toggleKey), order, "catalog")
    assert.equal(sold.status,200)
    const otherDish = () => post(checkout, {tableToken,claim,items:[{productId:"second-test-dish",quantity:1,optionIds:[]}]},cookie)
    assert.equal((await otherDish()).status,201,"dish B stays orderable without another review")
    assert.ok([201,400].includes(attempt.status))
    assert.equal((await staffPost(change,toggleKey)).status,200)
    assert.equal((await catalogRow()).price_reviewed_revision, previous.revision+1)
    assert.equal(Number((await catalogRow()).price_reviewed_at),review.reviewedAt)
    await assert.rejects(saveCatalog(previous), {status:409})
    const soldOut = await readCatalog()
    assert.deepEqual(soldOut,{...previous,revision:previous.revision+1,
      items:previous.items.map(i=>i.id===product?{...i,available:false}:i)})

    assert.equal((await order()).status,400)
    assert.equal((await staffPost({...change,available:true})).status,409)
    assert.equal((await staffPost({...change,available:true,expectedRevision:String(soldOut.revision)})).status,200)
    assert.equal((await order()).status,201)
    assert.equal(Number((await catalogRow()).price_reviewed_at),review.reviewedAt)
    assert.deepEqual(await provenance(),approvals)
    assert.deepEqual(await historyLines(),originalLines)
    // Every full save, even a non-price edit, cancels approval. A quick
    // change cannot manufacture the missing review or revive older metadata.
    for (const edit of [
      menu => { menu.items[0].price++ },
      menu => { menu.items[0].options[0].price++ },
      menu => { menu.settings.tagline = "Updated menu" },
    ]) {
      const menu = await readCatalog()
      edit(menu)
      const full = await saveCatalog(menu)
      assert.equal((await catalogRow()).price_reviewed_revision, null)
      assert.equal((await otherDish()).status,409)
      const disable = {...change, expectedRevision:String(full.revision)}
      assert.equal((await staffPost(disable)).status,200)
      assert.equal((await catalogRow()).price_reviewed_at,null)
      assert.equal((await otherDish()).status,409)
      // Review while A is unavailable. Its product and option prices still count.
      const approval = await reviewCatalogPrices(full.revision+1,"test")
      const enable = {...disable,available:true,expectedRevision:String(full.revision+1)}
      assert.equal((await staffPost(enable)).status,200)
      assert.equal(Number((await catalogRow()).price_reviewed_at),approval.reviewedAt)
      assert.equal((await order()).status,201)
    }
    assert.deepEqual(await historyLines(),originalLines)
    await assert.rejects(query("UPDATE restaurant_catalogs SET price_reviewed_revision=revision-1"),{code:"23514"})
    await assert.rejects(query("UPDATE restaurant_catalogs SET price_reviewed_at=NULL"),{code:"23514"})
    for (const timestamp of [0,-1,Date.now()+86400000]) {
      await query("UPDATE restaurant_catalogs SET price_reviewed_revision=revision,price_reviewed_at=$1",[timestamp])
      const menu = await readCatalog()
      assert.equal((await staffPost({...change,available:!menu.items[0].available,expectedRevision:String(menu.revision)})).status,200)
      const row = await catalogRow()
      assert.equal(row.price_reviewed_revision,null)
      assert.equal(row.price_reviewed_at,null)
      assert.equal((await otherDish()).status,409)
    }
    const disabled = await catalogRow()
    const broken = JSON.parse(disabled.payload)
    broken.items[0].options[0].price = -1
    await query("UPDATE restaurant_catalogs SET payload=$1",[JSON.stringify(broken)])
    await assert.rejects(reviewCatalogPrices(disabled.revision,"test"),{status:422})
    const restore = {...change,available:true,expectedRevision:String(disabled.revision)}
    const invalidCatalog = await staffPost(restore)
    assert.equal(invalidCatalog.status,503)
    assert.deepEqual(await invalidCatalog.json(),{error:"unavailable"})
    assert.equal((await catalogRow()).price_reviewed_revision,null)
    await query("UPDATE restaurant_catalogs SET payload=$1",[disabled.payload])
    assert.equal((await staffPost(restore)).status,200)
    await reviewCatalogPrices(disabled.revision+1,"test")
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
    const throttled = await query(`SELECT e.delivered_at,e.attempts FROM realtime_outbox e
      JOIN table_visits v ON v.id::text=e.aggregate_id AND v.revision=e.version
      JOIN dine_in_orders o ON o.visit_id=v.id WHERE o.id=$1 AND e.event_type='operations.changed'`,[paid])
    assert.deepEqual(throttled.rows,[{delivered_at:null,attempts:1}])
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
    // The intentionally inconsistent closed fixture must not appear as live service.
    const overview = load("../../app/api/admin/tables/overview/route.ts")
    assert.equal((await overview.GET(new Request("https://localhost/",{headers:{cookie:staff}}))).status,503)
    await query("UPDATE visit_tables SET released_at=assigned_at+1 WHERE visit_id=$1",[info.visitId])
    console.log("PASS M04 lifecycle, locked races, rollback, shared bill, availability, mocked outbox and paid protection")
    return accept
  } finally {
    next.after = originalAfter
    globalThis.fetch = original
    process.env.REALTIME_ENABLED = "false"
  }
}
