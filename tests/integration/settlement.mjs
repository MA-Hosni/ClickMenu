import assert from "node:assert/strict"
import { checkSummary, checkLists } from "./operations.mjs"
import { createRequire } from "node:module"
const load = createRequire(import.meta.url)

export async function checkSettlement({query, post, tables, race, staff, counter, key, context, checkout, resetInfo, failAt}) {
  const { GET, POST } = load("../../app/api/admin/settlement/route.ts")
  const { POST: operations } = load("../../app/api/admin/operations/route.ts")
  const { POST: owner } = load("../../app/api/dine-in/session/route.ts")
  const { POST: reset } = load("../../app/api/admin/ownership/reset/route.ts")
  const { readCatalog, saveCatalog, reviewCatalogPrices } = load("../../features/catalog/catalog-store.ts")
  const menu = await readCatalog()
  menu.items[0].price = 4800
  menu.items[0].options[0].price = 200
  menu.items[1].price = 0
  menu.items[1].available = true
  const saved = await saveCatalog(menu)
  await reviewCatalogPrices(saved.revision,"settlement")
  const dish = {productId:menu.items[0].id, quantity:2, optionIds:[menu.items[0].options[0].id]}
  const free = {productId:menu.items[1].id, quantity:3, optionIds:[]}
  const {table,url} = await tables.create("5")
  const tableId = table.id
  const tableToken = new URL(url).pathname.split("/").pop()
  const get = (params, cookie=staff, handler=GET) => handler(new Request("https://localhost/?"+new URLSearchParams(params),{headers:{cookie}}))
  const review = async () => {
    const response = await get({tableId})
    assert.equal(response.status,200)
    return response.json()
  }
  const history = async visitId => {
    const response = await get({visitId})
    assert.equal(response.headers.has("X-Settlement-Key"), false)
    assert.equal(response.headers.has("X-Settlement-Scope"), false)
    assert.equal(response.status,200)
    return response.json()
  }
  const scan = async (cookie="",restart,orderKey,completed) => {
    const response = await post(context,{tableToken,restart,completed},cookie,orderKey)
    assert.equal(response.status,200)
    return {...await response.json(),cookie:response.headers.getSetCookie().at(-1)?.split(";")[0] ?? cookie}
  }
  let phone = await scan()
  const order = (items=[dish], proof=phone, id=key()) => post(checkout,{tableToken,claim:proof.claim,items},proof.cookie,id)
  const submit = async (items,id) => {
    const response = await order(items,phone,id)
    assert.equal(response.status,201)
    phone = await scan(phone.cookie)
    assert.equal(phone.state,"owner")
    return (await response.json()).orderId
  }
  const move = (ticket,status,revision=1) => post(operations,{ticket,status,expectedRevision:String(revision),
    ...(status==="cancelled"?{reason:"returned"}:{})},staff)
  const complete = async ticket => {
    for (const [index,status] of ["confirmed","preparing","completed"].entries())
      assert.equal((await move(ticket,status,index+1)).status,200)
  }
  const intent = (view,outcome="paid",method="cash") => ({
    tableId, visitId:view.visitId, generation:view.generation, expectedRevision:view.expectedRevision, billRevision:view.billRevision,
    amount:view.outstanding, confirmed:true, outcome,
    ...(outcome==="paid"?{method}:outcome==="unpaid"?{reason:"left without paying"}:{}),
  })
  const close = (body,id=key(),cookie=staff) => post(POST,body,cookie,id)
  const compete = async (a,b) => (await race(a,b,tableId)).map(r=>r.status).sort()
  async function raceAndReplayClosure(command) {
    const ids = [key(),key()]
    const send = i => close(command,ids[i],i===0 ? staff : counter)
    const results = await race(()=>send(0),()=>send(1),tableId)
    assert.deepEqual(results.map(r=>r.status).sort(),[200,409])
    const winner = results.findIndex(r=>r.ok)
    const receipt = await results[winner].json()
    assert.deepEqual(await (await send(winner)).json(),receipt)
    assert.equal((await query("SELECT count(*) FROM payments WHERE visit_id=$1",[command.visitId])).rows[0].count,"0")
    assert.equal((await query("SELECT count(*) FROM activity_events WHERE target_id=$1 AND action='staff.settle'",[command.visitId])).rows[0].count,"1")
  }
  const released = async view => {
    assert.equal(await review(),null)
    await checkSummary(staff,tableId,null)
    const row = (await query(`SELECT v.ordering_gate,v.closed_at, a.released_at,s.revoked_at,
      c.revoked_at AS proof,t.occupancy_generation FROM table_visits v JOIN visit_tables a ON a.visit_id=v.id
      JOIN restaurant_tables t ON t.id=a.table_id JOIN visit_participants s ON s.visit_id=v.id
      JOIN participant_credentials c ON c.participant_id=s.id WHERE v.id=$1`,[view.visitId])).rows[0]
    assert.ok(row.closed_at)
    assert.equal(row.ordering_gate,"locked")
    assert.equal(row.released_at,row.closed_at)
    assert.equal(row.revoked_at,row.closed_at)
    assert.ok(row.proof)
    assert.equal(Number(row.occupancy_generation),Number(view.generation)+1)
    const fresh = await scan()
    assert.equal(fresh.state,"available")
    assert.equal(fresh.session,null)
    assert.equal(fresh.paid,undefined)
    assert.equal(await review(),null)
    return fresh
  }

  assert.equal((await get({tableId},"")).status,401)
  assert.equal(await review(),null)
  const firstProof = phone, originalKey = key()
  const first = await submit([dish,free],originalKey)
  for (const [i,status] of ["confirmed","preparing","completed"].entries()) {
    const view = await review()
    await checkSummary(staff,tableId,view)
    assert.equal(view.unfinished,1)
    for (const outcome of ["paid","zero","unpaid"]) {
      const response = await close(intent(view,outcome))
      assert.equal(response.status,409)
      assert.equal((await response.json()).error,"unfinished_items")
    }
    assert.equal((await move(first,status,i+1)).status,200)
  }
  const before = await review()
  assert.equal(before.accepted,10000)
  const nextMenu = await readCatalog()
  nextMenu.items[0].price = 5300
  await reviewCatalogPrices((await saveCatalog(nextMenu)).revision,"settlement")
  await complete(await submit())
  assert.equal((await close(intent(before))).status,409)
  const two = await review()
  const rejected = await submit()
  assert.equal((await move(rejected,"rejected")).status,200)
  assert.equal((await close(intent(two))).status,409)
  const view = await review()
  assert.equal(view.outstanding,21000)
  await checkSummary(staff,tableId,view)
  assert.equal(view.outstanding,two.outstanding)
  assert.equal(view.count,3)
  assert.equal(view.requested,false)
  assert.equal(view.rounds[0].items.find(i=>i.unit).options[0].price,200)
  const body = intent(view)
  assert.equal((await close(body,key(),"")).status,401)
  assert.equal((await close({...body,confirmed:false})).status,400)
  assert.equal((await close({...body,method:"wire"})).status,400)
  assert.equal((await close({...body,amount:1000})).status,409)
  assert.equal((await close(intent(view,"zero"))).status,409)
  for (const patch of [{amount:-1},{amount:1.5},{amount:Number.MAX_SAFE_INTEGER+1},{billRevision:1},
    {generation:"0"},{expectedRevision:undefined},{reason:"extra"},{items:[dish]}])
    assert.equal((await close({...body,...patch})).status,400)
  const drift = state => query(`UPDATE order_item_fulfillments SET state=$1 WHERE line_id IN
    (SELECT id FROM dine_in_order_items WHERE order_id=$2)`,[state,first])
  await drift("preparing")
  assert.equal((await get({tableId})).status,503)
  assert.equal((await close(body)).status,503)
  await drift("served")
  assert.deepEqual(await review(),view)
  const next = load("next/server")
  const originalAfter = next.after, originalFetch = globalThis.fetch
  const callbacks = []
  const id = key()
  const access = await get({tableId})
  const scope = access.headers.get("x-settlement-scope")
  const wrappingKey = access.headers.get("x-settlement-key")
  assert.match(scope,/^[0-9a-f]{32}$/)
  assert.equal(Buffer.from(wrappingKey,"base64").length,32)
  assert.match(access.headers.get("cache-control"),/private, no-store/)
  const different = await get({tableId},counter)
  assert.notEqual(different.headers.get("x-settlement-scope"),scope)
  assert.notEqual(different.headers.get("x-settlement-key"),wrappingKey)
  const scoped = (cookie,originalScope=scope) => POST(new Request("https://localhost/",{
    method:"POST",body:JSON.stringify(body),headers:{cookie,origin:"https://localhost",
      "content-type":"application/json","idempotency-key":id,"x-settlement-scope":originalScope},
  }))
  assert.equal((await scoped(counter)).status,401)
  const replay = () => scoped(staff)
  const snapshot = async () => (await query(`SELECT
    (SELECT count(*) FROM visit_settlements) AS closes, (SELECT count(*) FROM settlement_lines) AS proof,
    (SELECT count(*) FROM payments) AS payments, (SELECT count(*) FROM payment_items) AS lines,
    (SELECT count(*) FROM activity_events) AS events, (SELECT count(*) FROM command_receipts) AS receipts,
    (SELECT count(*) FROM realtime_outbox) AS outbox`)).rows[0]
  const baseline = await snapshot()
  try {
    next.after = callback => callbacks.push(callback)
    process.env.REALTIME_ENABLED="true"
    globalThis.fetch = async () => new Response(null,{status:429})
    for (const name of ["payments","payment_items","visit_settlements","settlement_lines","table_visits","participant_credentials","visit_participants",
      "visit_tables","restaurant_tables","realtime_outbox","command_receipts","activity_events"]) {
      if (["table_visits","participant_credentials","visit_participants","visit_tables","restaurant_tables"].includes(name)) {
        await query("CREATE TRIGGER inject AFTER UPDATE ON "+name+" FOR EACH ROW EXECUTE FUNCTION fail_write()")
        try { assert.equal((await replay()).status,503,name) }
        finally { await query("DROP TRIGGER inject ON "+name) }
      } else await failAt(name,replay,503)
      assert.deepEqual(await review(),view)
      assert.deepEqual(await snapshot(),baseline)
      assert.equal((await scan(phone.cookie)).state,"owner")
      assert.equal(callbacks.length,0)
    }
    assert.deepEqual(await compete(replay,()=>close(body,id,counter)),[200,200])
    assert.equal(callbacks.length,2)
    for (const callback of callbacks) await callback()
    const event = await query("SELECT delivered_at,attempts FROM realtime_outbox WHERE aggregate_id=$1 AND version=(SELECT revision FROM table_visits WHERE id=$1)",[view.visitId])
    assert.deepEqual(event.rows,[{delivered_at:null,attempts:1}])
  } finally {
    process.env.REALTIME_ENABLED="false"
    next.after=originalAfter
    globalThis.fetch=originalFetch
  }
  const receipt = await (await replay()).json()
  assert.equal(receipt.resourceId,view.visitId)
  for (const patch of [{method:"card"},{amount:0},{visitId:first}])
    assert.equal((await close({...body,...patch},id)).status,409)
  const payment = await history(view.visitId)
  assert.equal(payment.outcome,"paid")
  assert.equal(payment.method,"cash")
  assert.equal(payment.collected,21000)
  assert.deepEqual([payment.kind,payment.gross,payment.discount,payment.tender,payment.reversed],["paid",21000,0,21000,0])
  assert.ok(Number.isSafeInteger(payment.paidAt) && payment.paidAt > 0)
  assert.equal(payment.paidAt,payment.closedAt)
  assert.deepEqual(payment.rounds,view.rounds)
  const allocations = await query(`SELECT p.item_count,i.quantity,i.unit_millimes,i.total_millimes,i.snapshot=to_jsonb(l) AS exact
    FROM payments p JOIN payment_items i ON i.payment_id=p.id JOIN dine_in_order_items l ON l.id=i.line_id
    WHERE p.visit_id=$1 ORDER BY i.unit_millimes`,[view.visitId])
  assert.deepEqual(allocations.rows.map(r=>[r.item_count,r.quantity,Number(r.unit_millimes),Number(r.total_millimes),r.exact]),
    [[3,3,0,0,true],[3,2,5000,10000,true],[3,2,5500,11000,true]])
  const audit = (await query(`SELECT e.device_ref,e.created_at,e.command_id FROM activity_events e
    JOIN payments p ON p.command_id=e.command_id AND e.device_ref=p.device_id
    WHERE e.target_id=$1 AND e.action='staff.settle'`,[view.visitId])).rows
  assert.equal(audit.length,1)
  assert.equal((await get({visitId:view.visitId},"")).status,401)
  const old = phone
  phone = await released(view)
  const returning = await scan(old.cookie)
  assert.equal((await scan(phone.cookie+"; "+old.cookie)).paid,true)
  assert.equal(returning.paid,true)
  assert.equal(returning.claim,undefined)
  assert.match(returning.restart,/^[a-f0-9]{64}$/)
  assert.equal((await scan(returning.cookie,"0".repeat(64))).paid,true)
  assert.equal((await scan(returning.cookie,returning.restart,key())).submitted,false)
  assert.equal((await scan(returning.cookie,returning.restart,undefined,first)).submitted,true)
  assert.equal((await scan(returning.cookie,returning.restart,undefined,tableId)).submitted,false)
  const prepare = await post(request => {
    request.headers.set("X-ClickMenu-Prepare","1")
    return context(request)
  },{tableToken,restart:returning.restart},old.cookie,originalKey)
  assert.equal(prepare.headers.has("set-cookie"),false)
  assert.equal((await prepare.json()).submitted,true)
  const receiptOnly = (proof=firstProof, marker=returning.restart, id=originalKey, items=[dish,free]) =>
    post(request => {
      request.headers.set("X-ClickMenu-Restart",marker)
      return checkout(request)
    },{tableToken,claim:proof.claim,items},proof.cookie,id)
  for (const proof of [{...firstProof,cookie:""},{...firstProof,cookie:phone.cookie}])
    assert.equal((await receiptOnly(proof)).status,409)
  assert.equal((await receiptOnly(firstProof,"0".repeat(64))).status,409)
  assert.equal((await receiptOnly(firstProof,returning.restart,originalKey,[dish])).status,409)
  assert.equal((await receiptOnly(phone,returning.restart,key())).status,409)
  assert.equal((await (await receiptOnly()).json()).orderId,first)
  const again = await scan(returning.cookie,returning.restart,originalKey)
  assert.equal(again.restarted,true)
  assert.equal(again.submitted,true)
  assert.equal((await scan(again.cookie,returning.restart,originalKey)).restarted,undefined)
  assert.notEqual(again.cookie,old.cookie)
  assert.equal(await review(),null)
  assert.equal((await order([dish,free],firstProof,originalKey)).status,409)
  const replacement = await submit()
  assert.equal((await receiptOnly()).status,409)
  const reopened = await get({tableId})
  assert.equal(reopened.headers.get("x-settlement-key"),wrappingKey)
  assert.equal(reopened.headers.get("x-settlement-scope"),scope)
  const partyB = await review()
  await checkSummary(staff,tableId,partyB)
  assert.notEqual(partyB.visitId,view.visitId)
  assert.equal(partyB.count,1)
  assert.equal(partyB.accepted,0)
  assert.equal((await scan(old.cookie)).state,"other")
  assert.equal((await scan(old.cookie,returning.restart,originalKey)).state,"other")
  assert.equal((await order([dish],old)).status,409)
  for (const input of [{action:"request"},{action:"cancel",ticket:replacement,revision:"1"}])
    assert.equal((await post(owner,{tableToken,claim:old.claim,...input},old.cookie)).status,409)
  assert.deepEqual(await (await replay()).json(),receipt)
  assert.equal((await close(body)).status,409)
  assert.deepEqual(await review(),partyB)
  assert.equal((await query("SELECT count(*) FROM payment_items WHERE visit_id=$1",[view.visitId])).rows[0].count,"3")
  assert.equal((await scoped(counter)).status,401)
  assert.equal((await move(replacement,"rejected")).status,200)
  const zero = intent(await review(),"zero")
  await raceAndReplayClosure(zero)
  await released(partyB)
  assert.equal((await history(partyB.visitId)).outcome,"zero")
  phone = await scan(again.cookie,returning.restart)
  for (const freeOnly of [true,false]) {
    const ticket = await submit(freeOnly?[free]:[dish])
    if (freeOnly) await complete(ticket)
    else assert.equal((await move(ticket,"cancelled")).status,200)
    const empty = await review()
    assert.equal(empty.outstanding,0)
    assert.equal((await close(intent(empty,"zero"))).status,200)
    const record = await history(empty.visitId)
    assert.equal(record.outcome,"zero")
    assert.equal(record.method,null)
    assert.equal(record.collected,0)
    assert.equal((await scan(phone.cookie)).paid,undefined)
    await released(empty)
    phone = await scan(phone.cookie)
  }
  await complete(await submit())
  const unpaid = intent(await review(),"unpaid")
  assert.equal((await close({...unpaid,reason:"  "})).status,400)
  await raceAndReplayClosure(unpaid)
  assert.equal((await scan(phone.cookie)).paid,undefined)
  const loss = await history(unpaid.visitId)
  assert.equal(loss.reason,unpaid.reason)
  assert.equal(loss.outstanding,11000)
  assert.equal(loss.collected,0)
  assert.equal(loss.method,null)
  assert.equal(loss.outcome,"unpaid")
  assert.equal((await query("SELECT reason FROM activity_events WHERE target_id=$1 AND action='staff.settle'",[unpaid.visitId])).rows[0].reason,unpaid.reason)
  phone = await released(unpaid)
  for (const method of ["card","other"]) {
    await complete(await submit())
    if (method==="card") assert.equal((await post(owner,{tableToken,claim:phone.claim,action:"request"},phone.cookie)).status,200)
    const reviewNow = await review()
    assert.equal(reviewNow.requested,method==="card")
    await checkSummary(staff,tableId,reviewNow)
    const pay = intent(reviewNow,"paid",method)
    assert.deepEqual(await compete(()=>close(pay),()=>close(pay,key(),counter)),[200,409])
    assert.equal((await history(pay.visitId)).method,method)
    if (method==="card") {
      await query(`INSERT INTO payment_reversals(id,created_at,amount_millimes,device_id,command_id,payment_id,reason)
        SELECT gen_random_uuid(),created_at+1,amount_millimes,device_id,gen_random_uuid(),id,'fixture' FROM payments WHERE visit_id=$1`,[pay.visitId])
      assert.equal((await history(pay.visitId)).collected,0)
      assert.equal((await close(pay)).status,409)
    }
    phone = await released(pay)
  }
  for (const rival of ["order","staff","unpaid","reset","customer"]) {
    const ticket = await submit()
    if (rival !== "customer") await complete(ticket)
    const current = await review()
    const pay = intent(current)
    const info = await (await get({tableId},staff,resetInfo)).json()
    const other = {
      order:()=>order(), staff:()=>move(ticket,"cancelled",4,"returned"),
      unpaid:()=>close(intent(current,"unpaid"),key(),counter),
      reset:()=>post(reset,{...info,confirmed:true},counter),
      customer:()=>post(owner,{tableToken,claim:phone.claim,action:"cancel",ticket,revision:"1"},phone.cookie),
    }[rival]
    const [result,competing] = await race(()=>close(pay),other,tableId)
    if (rival==="customer") assert.deepEqual([result.status,competing.status],[409,200])
    else if (rival==="reset") {
      assert.deepEqual([result.status,competing.status].sort(),[200,409])
    } else if (result.ok) assert.equal(competing.status,409)
    else {
      assert.equal(result.status,409)
      assert.equal(competing.status,rival==="order"?201:200)
    }
    if (rival==="order" && competing.ok) await complete((await competing.json()).orderId)
    const remaining = await review()
    if (remaining) assert.equal((await close(intent(remaining,remaining.outstanding?"paid":"zero"))).status,200)
    phone = await released(current)
  }
  assert.equal((await query("SELECT count(*) FROM payments WHERE visit_id=$1",[view.visitId])).rows[0].count,"1")
  console.log("PASS M05 three-round turnover, exact allocations, ten rollback stages, payment methods, races and closure history")
  const { endSession } = load("../../features/admin/auth/session.ts")
  await checkLists({query,staff,tableId,detail:history,tables})
  // Contract 6. A completed ticket is terminal, but its visit can still accept another round.
  const roundsMenu = await readCatalog()
  const [coffee, cake] = roundsMenu.items
  coffee.price = 3000
  coffee.name.en = "Coffee"
  cake.price = 4500
  cake.name.en = "Cake"
  await reviewCatalogPrices((await saveCatalog(roundsMenu)).revision, "rounds")
  // Keep this workload separate from the table used by the settlement races.
  const roundsTable = await tables.create("Coffee and cake")
  const token = new URL(roundsTable.url).pathname.split("/").pop()
  const current = async () => {
    const response = await get({tableId: roundsTable.table.id})
    assert.equal(response.status, 200)
    return response.json()
  }
  const observe = async (cookie = "") => {
    const response = await post(context, {tableToken: token}, cookie)
    assert.equal(response.status, 200)
    return {...await response.json(), cookie: response.headers.getSetCookie().at(-1)?.split(";")[0] ?? cookie}
  }
  const sendRound = async (product, proof, id) => {
    const items = [{productId: product.id, quantity: 1, optionIds: []}]
    const response = await post(checkout, {tableToken: token, claim: proof.claim, items}, proof.cookie, id)
    assert.ok(response.ok, "round submission returned " + response.status)
    return (await response.json()).orderId
  }
  const stages = ["pending", "confirmed", "preparing", "completed"]
  for (const [index, stage] of stages.entries()) {
    const original = await observe()
    assert.equal(original.state, "available")
    const firstKey = key(), secondKey = key()
    assert.notEqual(firstKey, secondKey)
    const firstTicket = await sendRound(coffee, original, firstKey)
    for (let i = 1; i <= index; i++)
      assert.equal((await move(firstTicket, stages[i], i)).status, 200)
    const beforeCake = await current()
    assert.equal(beforeCake.count, 1)
    assert.equal(beforeCake.rounds[0].status, stage)
    assert.equal(beforeCake.rounds[0].total, 3000)
    const customer = await observe(original.cookie)
    assert.equal(customer.state, "owner")
    const secondTicket = await sendRound(cake, customer, secondKey)
    assert.notEqual(firstTicket, secondTicket)
    const replayed = await sendRound(coffee, original, firstKey)
    assert.equal(replayed, firstTicket)
    const afterCake = await current()
    assert.equal(afterCake.visitId, beforeCake.visitId)
    assert.equal(afterCake.count, 2)
    assert.deepEqual(afterCake.rounds[0], beforeCake.rounds[0])
    const secondRound = afterCake.rounds[1]
    assert.equal(secondRound.status, "pending")
    assert.deepEqual(secondRound.items.map(item => [item.name, item.quantity, item.total]), [["Cake", 1, 4500]])
    const { session } = await observe(customer.cookie)
    assert.equal(session.accepted, index ? 3000 : 0)
    assert.equal(session.pending, index ? 4500 : 7500)
    for (let i = index + 1; i < stages.length; i++)
      assert.equal((await move(firstTicket, stages[i], i)).status, 200)
    await complete(secondTicket)
    const bill = await current()
    assert.equal(bill.outstanding, 7500)
    assert.equal((await close({...intent(bill), tableId: roundsTable.table.id})).status, 200)
    const record = await history(beforeCake.visitId)
    assert.deepEqual([record.finalAmount, record.collected, record.outstanding], [7500, 7500, 0])
    assert.deepEqual(record.rounds, bill.rounds)
    assert.equal(await current(), null)
    console.log("PASS scenario 6 coffee then cake at", stage)
  }
  const { checkMemberRaces } = await import("./visit-member.mjs")
  await checkMemberRaces({query,post,failAt,staff,counter,key,checkout,reset,info:()=>get({tableId:roundsTable.table.id},staff,resetInfo),
    tableId:roundsTable.table.id,token,coffee,current,observe,sendRound,complete,close,intent,race})
  const { postgresAuthStore } = load("../../features/admin/auth/auth-store.ts")
  await endSession(postgresAuthStore(),counter)
  const loggedOut = await get({tableId},counter)
  assert.equal(loggedOut.status,401)
  assert.equal(loggedOut.headers.has("x-settlement-key"),false)
  assert.equal((await scoped(counter,different.headers.get("x-settlement-scope"))).status,401)
  return async () => {
    const expired = await get({tableId})
    assert.equal(expired.status,401)
    assert.equal(expired.headers.has("x-settlement-key"),false)
    return replay()
  }
}
