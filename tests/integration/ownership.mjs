import assert from "node:assert/strict"
import { createRequire } from "node:module"
import { randomBytes, randomUUID } from "node:crypto"

const load = createRequire(import.meta.url)
const key = () => randomBytes(32).toString("base64url")
const origin = "https://localhost"
const post = (handler, body, cookie = "", id = key()) => handler(new Request(origin, {
  method: "POST", headers: { origin, cookie, "x-test-ip": "192.0.2.44", "content-type": "application/json", "idempotency-key": id },
  body: JSON.stringify(body),
}))

export async function checkOwnership(query, staff, profile, counter, config) {
  process.env.REALTIME_ENABLED = "false"
  const { createRestaurantTableStore } = load("../../features/tables/table-store.ts")
  const { createTableOperations, InvalidTableRotationRequestError } = load("../../features/tables/table-operations.ts")
  const { readPublicCatalog } = load("../../features/catalog/catalog-store.ts")
  const { POST: checkout } = load("../../app/api/dine-in/orders/route.ts")
  const tables = createTableOperations(createRestaurantTableStore(), { siteUrl: origin })
  const { table, url } = await tables.create("Ownership")
  const tableToken = new URL(url).pathname.split("/").pop()
  const items = (await readPublicCatalog()).items.map(dish => ({ productId: dish.id, quantity: 2, optionIds: [] }))
  const body = { tableToken, items }
  const { POST: context } = load("../../app/api/dine-in/context/route.ts")
  const { GET: resetInfo, POST: reset } = load("../../app/api/admin/ownership/reset/route.ts")
  const observe = async (cookie = "") => {
    const res = await post(context, { tableToken }, cookie)
    assert.equal(res.status, 200)
    const header = res.headers.get("set-cookie")
    if (header) {
      for (const part of ["HttpOnly", "SameSite=Lax", "Secure", "Max-Age="]) assert.ok(header.includes(part))
      cookie = header.split(";")[0]
    }
    return { ...await res.json(), cookie, key: key() }
  }
  const send = (browser, overrides = {}) => post(checkout, { ...body, claim: browser.claim, ...overrides }, browser.cookie, browser.key)
  const count = async name => (await query("SELECT count(*)::int n FROM " + name)).rows[0].n
  const { checkSettings } = await import("./operations.mjs")
  const control = await checkSettings({ query, staff, counter, key, post, observe, send, config })
  const [a, b] = await Promise.all([observe(), observe()])
  assert.equal((await post(checkout, body)).status, 400)
  assert.equal((await observe(a.cookie)).claim, a.claim)
  for (const old of [undefined, "true", "false"]) {
    if (old === undefined) delete process.env.CLICKMENU_V2_ENABLED
    else process.env.CLICKMENU_V2_ENABLED = old
    const same = await observe(a.cookie)
    assert.equal(same.claim, a.claim)
    assert.equal(same.orderingEnabled, true)
    assert.equal((await post(checkout, body)).status, 400)
  }
  delete process.env.CLICKMENU_V2_ENABLED
  delete process.env.DINE_IN_ORDER_INTAKE_ENABLED
  assert.equal((await send(a)).status, 503)
  process.env.DINE_IN_ORDER_INTAKE_ENABLED = "true"
  assert.equal((await send({ ...a, cookie: a.cookie.split("=")[0] + "=" + key() })).status, 409)
  assert.equal((await send({ ...a, cookie: "" })).status, 409)
  process.env.DINE_IN_ORDER_INTAKE_ENABLED = "false"
  assert.equal((await send(a)).status, 503)
  process.env.DINE_IN_ORDER_INTAKE_ENABLED = "true"
  const saved = (await query("SELECT payload FROM restaurant_catalogs WHERE id=1")).rows[0].payload
  for (const field of [{available: false}, {price: -1}]) {
    const catalog = JSON.parse(saved)
    Object.assign(catalog.items[0], field)
    await query("UPDATE restaurant_catalogs SET payload=$1", [JSON.stringify(catalog)])
    assert.equal((await send(a)).status, field.available === false ? 400 : 409)
  }
  await query("UPDATE restaurant_catalogs SET payload=$1", [saved])
  assert.equal(a.state, "available")
  assert.notEqual(a.cookie, b.cookie)
  assert.equal(await count("table_visits"), 0)
  assert.equal((await send(a, { items: [] })).status, 400)
  assert.equal(await count("table_visits"), 0)

  const relations = ["table_visits", "visit_tables", "visit_participants", "participant_credentials",
    "dine_in_orders", "dine_in_order_items", "order_item_fulfillments", "order_item_events", "activity_events"]
  const counts = async () => {
    const result = []
    for (const name of relations) result.push(await count(name))
    return result
  }
  const before = await counts()
  await query(`CREATE FUNCTION fail_write() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN RAISE EXCEPTION 'simulated write failure'; END $$`)
  async function failAt(name, action, status = 500) {
    await query("CREATE TRIGGER inject AFTER INSERT ON " + name + " FOR EACH ROW EXECUTE FUNCTION fail_write()")
    try { assert.equal((await action()).status, status, name) }
    finally { await query("DROP TRIGGER inject ON " + name) }
  }
  for (const name of relations) {
    await failAt(name, () => send(a))
    assert.deepEqual(await counts(), before)
    assert.equal((await observe(a.cookie)).claim, a.claim)
  }
  console.log("PASS intake, catalog rejection and rollback at all nine write stages")

  // Hold the physical row on the fixture connection until two distinct backends queue.
  async function race(first, second, target = table.id) {
    await query("BEGIN")
    if (target === "catalog") await query("SELECT id FROM restaurant_catalogs WHERE id=1 FOR UPDATE")
    else await query("SELECT id FROM restaurant_tables WHERE id=$1 FOR UPDATE", [target])
    const pending = Promise.all([first(), second()])
    try {
      const until = Date.now() + 5000
      while (true) {
        await query("SELECT pg_stat_clear_snapshot()")
        const waiting = await query(`SELECT pid FROM pg_stat_activity WHERE datname=current_database()
          AND wait_event_type='Lock' AND pid<>pg_backend_pid()`)
        if (waiting.rowCount >= 2) break
        assert.ok(Date.now() < until, "two independent blocked transactions")
        await new Promise(resolve => setTimeout(resolve, 10))
      }
    } finally { await query("COMMIT") }
    return pending
  }
  const results = await race(() => send(a), () => send(b))
  assert.deepEqual(results.map(r => r.status).sort(), [201, 409])
  const winner = results[0].status === 201 ? a : b
  const loser = winner === a ? b : a
  const receipt = await results.find(r => r.status === 201).json()
  assert.equal((await observe(winner.cookie)).state, "owner")
  assert.equal((await observe(loser.cookie)).state, "other")
  assert.deepEqual(await (await send(winner)).json(), receipt)
  assert.equal((await send({ ...winner, cookie: loser.cookie })).status, 409)
  assert.equal((await send(winner, { notes: "changed" })).status, 409)
  await assert.rejects(tables.update(table.id, { isActive: false }, table.qrVersion), /changed/)
  const held = (await query(`SELECT o.total_millimes, i.line_subtotal_millimes, i.quantity, f.quantity AS units
    FROM dine_in_orders o JOIN dine_in_order_items i ON o.id=i.order_id AND o.visit_id=i.visit_id
    JOIN order_item_fulfillments f ON f.line_id=i.id JOIN order_item_events e ON e.fulfillment_id=f.id
    WHERE o.id=$1 AND o.origin='guest' AND f.state='pending' AND e.to_state='pending'`, [receipt.orderId])).rows
  assert.equal(held.length, 2)
  assert.ok(held.every(row => row.quantity === row.units && row.total_millimes === "22000"))
  const current = (await query(`SELECT v.id AS "visitId", v.revision AS "expectedRevision",
    t.table_id AS "tableId", t.generation FROM table_visits v JOIN visit_tables t ON v.id=t.visit_id`)).rows[0]
  const info = cookie => resetInfo(new Request(origin + "/?tableId=" + table.id, { headers: {cookie} }))
  assert.equal((await info("")).status, 401)
  assert.deepEqual(await (await info(staff)).json(), current)
  const command = { ...current, confirmed: true }
  assert.equal((await post(reset, { ...command, confirmed: false }, staff)).status, 400)
  assert.equal((await post(reset, { ...command, expectedRevision: "99" }, staff)).status, 409)
  const id = key()
  const revoke = () => post(reset, command, staff, id)
  assert.equal((await post(reset, command)).status, 401)
  const [revoked, replay] = await race(revoke, () => send(winner))
  assert.equal(revoked.status, 200)
  assert.ok([200, 409].includes(replay.status))
  assert.equal((await send(winner)).status, 409)
  assert.equal((await send(loser)).status, 409)
  const revokedContext = await post(context, { tableToken }, winner.cookie)
  assert.equal((await revokedContext.json()).state, "unowned")
  assert.match(revokedContext.headers.get("set-cookie"), /Max-Age=0/)
  assert.equal((await send({ ...winner, key: key() })).status, 409)
  const c = await observe(), d = await observe()
  assert.equal(c.state, "unowned")
  await failAt("activity_events", () => send(c))
  assert.equal((await observe(c.cookie)).state, "unowned")
  const claims = await race(() => send(c), () => send(d))
  assert.deepEqual(claims.map(r => r.status).sort(), [201, 409])
  const duplicateResets = await race(revoke, revoke)
  assert.deepEqual(duplicateResets.map(r => r.status), [200, 200])
  assert.deepEqual(await duplicateResets[0].json(), await duplicateResets[1].json())
  assert.equal((await post(reset, command, staff)).status, 409)
  assert.equal((await observe((claims[0].status === 201 ? c : d).cookie)).state, "owner")
  for (const name of ["visit_tables", "visit_participants", "table_visits"]) assert.equal(await count(name), 1)
  assert.equal(await count("participant_credentials WHERE revoked_at IS NULL"), 1)
  assert.equal(await count("dine_in_orders WHERE visit_id IS NOT NULL"), 2)
  assert.equal(await count("order_item_events"), items.length * 2)
  const next = claims[0].status === 201 ? c : d
  assert.equal((await send({ ...winner, cookie: next.cookie })).status, 409)
  assert.equal(await count("activity_events WHERE action='ordering.reset'"), 1)
  assert.equal(await count("command_receipts WHERE operation='ordering.reset'"), 1)
  const other = await tables.create("Other")
  const otherToken = new URL(other.url).pathname.split("/").pop()
  assert.equal((await (await post(context, { tableToken: otherToken }, next.cookie)).json()).state, "available")
  assert.equal((await send(next, { tableToken: otherToken })).status, 409)
  // Simulate release only in the isolated fixture. No closure endpoint in M02.
  await query(`UPDATE participant_credentials SET revoked_at=issued_at+1 WHERE revoked_at IS NULL;
    UPDATE table_visits SET state='closed', ordering_gate='locked',closed_at=created_at+1;
    UPDATE visit_tables SET released_at=assigned_at+1;
    UPDATE restaurant_tables SET occupancy_generation=occupancy_generation+1`)
  assert.equal((await send(next)).status, 409)
  assert.equal((await observe()).session, null)
  const fresh = await observe()
  const duplicates = await race(() => send(fresh), () => send(fresh))
  assert.deepEqual(duplicates.map(r => r.status).sort(), [200, 201])
  assert.deepEqual(await duplicates[0].json(), await duplicates[1].json())
  assert.equal((await send(loser)).status, 409)
  assert.equal(await count("table_visits"), 2)
  assert.equal(await count("dine_in_orders WHERE visit_id IS NOT NULL"), 3)
  await tables.rotate(table.id, randomUUID(), 1)
  assert.equal((await send(fresh)).status, 404)
  const lifecycle = await tables.create("QR lifecycle")
  const originalToken = new URL(lifecycle.url).pathname.split("/").pop()
  const qrId = lifecycle.table.id
  await tables.update(qrId, { isActive: false }, 1)
  await assert.rejects(tables.update(qrId, { isActive: true }, 1), InvalidTableRotationRequestError)
  await assert.rejects(tables.deleteCredential(qrId), InvalidTableRotationRequestError)
  const renewed = await tables.rotate(qrId, randomUUID(), 1, true)
  await assert.rejects(tables.update(qrId, { isActive: false }, 1), /changed/)
  assert.equal(await tables.resolve(originalToken), null)
  assert.equal((await tables.resolve(new URL(renewed.url).pathname.split("/").pop())).label, "QR lifecycle")
  await tables.update(qrId, { isActive: false }, 2)
  await assert.rejects(tables.deleteCredential(qrId, 1), /inactive QR/)
  await tables.deleteCredential(qrId, 2)
  // Racing deactivation must never strand an active visit behind a disabled QR.
  const changing = await tables.create("Changing")
  const changingToken = new URL(changing.url).pathname.split("/").pop()
  const observed = await post(context, { tableToken: changingToken })
  const changingBody = { ...body, tableToken: changingToken, claim: (await observed.json()).claim }
  const changingCookie = observed.headers.get("set-cookie").split(";")[0]
  const [activation, deactivated] = await race(
    () => post(checkout, changingBody, changingCookie),
    () => tables.update(changing.table.id, { isActive: false }, changing.table.qrVersion).then(() => true, error => {
      assert.match(error.message, /changed/)
      return false
    }), changing.table.id)
  assert.equal(activation.status, deactivated ? 404 : 201)
  const state = (await query(`SELECT qr_status, visit_id FROM restaurant_tables t LEFT JOIN visit_tables a
    ON t.id=a.table_id AND released_at IS NULL WHERE t.id=$1`, [changing.table.id])).rows[0]
  assert.equal(state.qr_status, deactivated ? "inactive" : "active")
  assert.equal(state.visit_id === null, deactivated)

  const { checkRounds } = await import("./rounds.mjs")
  await checkRounds({ query, post, tables, race, staff, key, context, checkout, resetInfo, failAt })
  if (process.env.CLICKMENU_TEST_CHROME === "1") {
    await checkPersistentBrowser(profile, context, checkout, { ...body, tableToken: otherToken })
  }
  const { checkProcessing } = await import("./processing.mjs")
  const retry = await checkProcessing({ query, post, tables, race, staff, counter, key, context, checkout, resetInfo, failAt })
  const { checkSettlement } = await import("./settlement.mjs")
  const replayPayment = await checkSettlement({query, post, tables, race, staff, counter, key, context, checkout, resetInfo, failAt})
  const { checkSwitchRaces } = await import("./operations.mjs")
  await checkSwitchRaces({control, query, staff, post, tables, checkout, context, key, failAt})
  return async () => {
    await control.expired()
    assert.equal((await replayPayment()).status, 401)
    assert.equal((await retry()).status, 401)
    assert.equal((await revoke()).status, 401)
    console.log("PASS first order, lost response, ownership races, reset and fresh reclaim")
  }
}

// Route localhost requests to the actual handlers backed by admin_test. The
// profile lives under schema-postgres's disposable directory across launches.
async function checkPersistentBrowser(profile, context, checkout, body) {
  const { chromium } = await import("@playwright/test")
  const open = async () => {
    const chrome = await chromium.launchPersistentContext(profile, { channel: "chrome", headless: true })
    await chrome.route("**/*", async route => {
      const request = route.request()
      const url = new URL(request.url())
      if (url.origin !== origin) return route.abort()
      if (url.pathname === "/") return route.fulfill({ contentType: "text/html", body: "<title>Checkout</title>" })
      const handler = url.pathname === "/context" ? context : checkout
      const response = await handler(new Request(request.url(), {
        method: "POST", headers: await request.allHeaders(), body: request.postData(),
      }))
      return route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() })
    })
    return chrome
  }
  async function observe(chrome) {
    const page = await chrome.newPage()
    await page.goto(origin)
    const result = await page.evaluate(async tableToken => {
      const response = await fetch("/context", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tableToken }),
      })
      return response.json()
    }, body.tableToken)
    assert.equal(await page.evaluate(() => document.cookie), "")
    return { page, result }
  }
  let chrome = await open()
  try {
    const [a, b] = await Promise.all([observe(chrome), observe(chrome)])
    assert.equal(a.result.state, "available")
    assert.equal(b.result.state, "available")
    const status = await a.page.evaluate(async ({ order, id }) => (await fetch("/orders", {
      method: "POST", headers: { "content-type": "application/json", "idempotency-key": id },
      body: JSON.stringify(order),
    })).status, { order: { ...body, claim: a.result.claim }, id: key() })
    assert.equal(status, 201)
    assert.equal((await observe(chrome)).result.state, "owner")
  } finally { await chrome.close() }
  chrome = await open()
  try {
    assert.equal((await observe(chrome)).result.state, "owner")
    console.log("PASS real HttpOnly proof across simultaneous tabs and Chrome restart")
  } finally { await chrome.close() }
}
