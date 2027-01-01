import { expect as playwrightExpect } from "@playwright/test"
import { createHash, randomBytes } from "node:crypto"
import { finishRecordings, responseFor } from "./lifecycle.mjs"
import path from "node:path"
import assert from "node:assert/strict"

// Cold Next development routes may compile during the first protected read.
const expect = playwrightExpect.configure({ timeout: 30000 })

export async function visit({
  association,
  realtime,
  browser,
  baseURL,
  pool,
  table,
  password,
  output,
  step,
}) {
  const rewards = process.argv.includes("--rewards") && await import("./rewards.mjs")
  const capture = process.argv.includes("--record")
  const recordings = []
  function recordVideoPage(page,name) {
    if(capture) recordings.push([page.video(),name])
  }
  const posts = []
  const count = (route) => posts.filter((p) => p === route).length
  const verifyCounts = (orders, bill, payment) => {
    assert.equal(count("/api/dine-in/orders"), orders)
    assert.equal(count("/api/dine-in/session"), bill)
    assert.equal(count("/api/admin/settlement"), payment)
  }

  async function open(staff = false, label) {
    const context = await browser.newContext({
      baseURL,
      ...(capture && {recordVideo:{dir:output,size:staff?{width:1280,height:900}:{width:390,height:844}}}),
      hasTouch: !staff && process.argv.includes("--visual"),
      serviceWorkers: "block",
      reducedMotion: "reduce",
      viewport: staff
        ? { width: 1280, height: 900 }
        : { width: 390, height: 844 },
    })
    // In the restart rehearsal only, preserve Next's startup handshake but
    // prevent dev hot reloads from navigating the cashier or customer tabs.
    if (association?.disable) {
      await context.routeWebSocket(url => url.pathname === "/_next/hmr", socket => {
        const server = socket.connectToServer()
        server.onClose(() => {})
        server.onMessage(message => {
          if (typeof message === "string" && JSON.parse(message).type === "built") return
          socket.send(message)
        })
      })
    }
    await context.route("**/*", (route) =>
      new URL(route.request().url()).origin === baseURL
        ? route.continue()
        : route.abort()
    )
    const page = await context.newPage()
    recordVideoPage(page,label ?? (staff?"staff":recordings.length?"successor":"customer"))
    page.setDefaultTimeout(45000)
    page.setDefaultNavigationTimeout(60000)
    page.on("request", (req) => {
      if (req.method() === "POST") posts.push(new URL(req.url()).pathname)
    })
    page.on("response", (res) => {
      if (res.status() >= 400)
        console.log("HTTP", res.status(), res.request().resourceType())
    })
    return page
  }
  let customer = await open()
  const staff = await open(true)
  async function checkOverview(tender,discount) {
    const res=await staff.request.get(baseURL+"/api/admin/club/analytics?period=all",{headers:{"X-ClickMenu-Report":"1"}})
    assert.equal(res.status(),200)
    const {data}=await res.json()
    assert.deepEqual([data.money.gross,data.money.tender,data.money.discount],[23200,tender,discount])
    console.log("PASS M08 History reconciliation",tender,discount)
  }
  await realtime?.monitor(staff)
  const go = async (page, url) => {
    await page.goto(url, { waitUntil: "domcontentloaded" })
  }
  const button = (page, name) =>
    page.getByRole("button", { name, exact: typeof name === "string" })
  const click = async (page, name) => {
    await button(page, name).click()
  }
  const shot = async (page, name) => {
    await page.evaluate(async () => {
      await document.fonts.ready
      await new Promise((r) =>
        requestAnimationFrame(() => requestAnimationFrame(r))
      )
    })
    if(capture&&process.argv.includes("--library"))await page.waitForTimeout(1500)
    await page.screenshot({
      path: path.join(output, name + ".jpg"),
      animations: "disabled",
      quality: 86,
    })
  }
  const dialog = (page) =>
    page === staff
      ? page.locator('[data-slot="sheet-content"]')
      : page.getByRole("dialog").last()
  const amount = (page, value) => expect(page).toContainText(value + " TND")
  const item = (page, name) =>
    page.locator("#menu article").filter({ hasText: name })
  const tea = async (page) =>
    item(page, "Mint tea").getByRole("button").last().click()
  const entry = "/t/" + table
  step("Homepage")
  await go(customer, "/")
  await expect(
    customer.getByRole("heading", { level: 1 })
  ).toHaveAccessibleName(process.argv.includes("--visual") ? /^Café Olive/ : "Café Olive")
  await shot(customer, "01-home")
  await customer.locator("[aria-labelledby=hero-title] a").click()
  await expect(customer.locator("#menu")).toBeInViewport()
  const campaignIssued=process.argv.includes("--campaign-issued")
  if(campaignIssued)await association.login(customer,shot)
  if(process.argv.includes("--admin-issued")){
    const {issueVoucher}=await import("./club-admin.mjs")
    await issueVoucher(browser,baseURL,password,pool)
  }
  if(association?.mode==="automatic"&&!campaignIssued) await association.login(customer,shot)
  const focused = rewards && process.argv.some(flag => ["--caps","--large","--dish-cap"].includes(flag))
  if (rewards && !focused && !process.argv.includes("--sole")) await rewards.portal(customer,shot,go,baseURL)
  step("Table menu")
  await go(customer, entry)
  if (focused) {
    await rewards.focusedCart({customer, staff, pool, shot, click, entry, go, password, table})
    if (capture) await finishRecordings(browser, recordings, output)
    return
  }
  await expect(item(customer, "Shakshuka")).toBeVisible()
  await expect(customer.locator("body")).toContainText("You’re at table 5")
  await expect(item(customer, "Shakshuka").getByRole("button")).toHaveCount(2)
  await expect(customer.locator("header")).toContainText("Café Olive")
  await shot(customer, "02-menu")
  assert.equal((await pool.query("SELECT * FROM visit_members")).rowCount,0)
  if (rewards && !process.argv.includes("--sole")) {
    await customer.getByRole("button",{name:/Choose your free dish.*Birthday/}).click()
    await expect(item(customer,"Shakshuka")).toContainText("Eligible for your reward")
    await shot(customer,"reward-menu")
  }
  step("Options")
  await item(customer, "Shakshuka").getByRole("button").last().click()
  await dialog(customer)
    .getByRole("checkbox", { name: /Olives/ })
    .check()
  await click(customer, /Increase/)
  await amount(dialog(customer), "14.800")
  await shot(customer, "03-options")
  await click(customer, /Add to order/)
  await tea(customer)
  step("Cart")
  await click(customer, /View order/)
  await amount(dialog(customer), "19")
  if(association?.mode==="automatic"){
    await expect(customer.locator("[data-ordering-member]")).toContainText("Sam Olive")
    await expect(customer.locator('input[autocomplete="name"]')).toHaveCount(0)
  } else await expect(customer.locator('input[autocomplete="name"]')).toBeVisible()
  await shot(customer, "04-cart")
  if (rewards && !process.argv.includes("--later")) await rewards.select(customer,shot,pool,recordVideoPage,entry)
  step("Order")
  await click(customer, "Place dine-in order")
  await expect(
    customer.getByRole("heading", { name: "Order received" })
  ).toBeVisible()
  verifyCounts(1, 0, 0)
  const first = (
    await pool.query(
      "SELECT visit_id,total_millimes::int AS amount,status FROM dine_in_orders"
    )
  ).rows
  assert.ok(
    first.length === 1 &&
      first[0].amount === roundOne &&
      first[0].status === "pending"
  )
  // Bind the browser-issued HttpOnly cookie to this visit without logging either value.
  const proofFor = async (page, visitId, retired) => {
    const { rows } = await pool.query(
      `SELECT a.table_id, c.digest FROM participant_credentials c
       JOIN visit_participants p ON p.id=c.participant_id
       JOIN visit_tables a ON a.id=p.assignment_id
       WHERE a.visit_id=$1 AND (c.revoked_at IS NOT NULL)=$2`,
      [visitId, retired]
    )
    assert.ok(rows.length === 1)
    const { table_id: id, digest } = rows[0]
    const proof = (await page.context().cookies(baseURL)).find(
      ({ name, value, httpOnly }) =>
        httpOnly &&
        name.startsWith("cm-order-" + id + "-") &&
        createHash("sha256")
          .update(JSON.stringify(["ordering", id, value]))
          .digest("hex") === digest
    )
    assert.ok(Boolean(proof))
    return proof.name + "=" + proof.value
  }
  assert.equal((await pool.query("SELECT * FROM visit_members")).rowCount,association?.mode==="automatic"?1:0)
  if(process.argv.includes("--catalog")) await rewards.retireSubmitted(pool,customer,shot)
  const originalProof = await proofFor(customer, first[0].visit_id, false)
  const trackingLink = association?.mode === "automatic" && !rewards && !realtime && !capture
    ? await dialog(customer).locator('a[href*="/track/"]').first().getAttribute("href")
    : null
  await shot(customer, "05-received")
  await click(customer, "I saved the tracking link")
  await expect(dialog(customer)).toContainText("Retry details were removed")
  await click(customer, "Order something else")
  await expect(dialog(customer)).toBeHidden()
  // Check route removal and real staff authorization against the same visit.
  async function verifyHistoryAccess(authenticated) {
    const status = async path => (await staff.request.get(baseURL + path, { maxRedirects: 0 })).status()
    assert.equal(await status("/api/admin/orders"), 404)
    for (const path of ["/api/admin/dine-in/orders?limit=25", "/api/admin/history"])
      assert.equal(await status(path), authenticated ? 200 : 401)
  }
  await verifyHistoryAccess(false)
  step("Login")
  await go(staff, "/admin/login")
  const field = staff.locator("input[type=password]")
  await field.fill(password)
  assert.ok((await field.inputValue()) === password)
  await responseFor(staff, baseURL + "/api/auth/login", () =>
    click(staff, "Sign in")
  )
  await staff.waitForURL("**/admin/tables")
  await expect(staff.locator("[data-service-table]")).toBeVisible()
  await verifyHistoryAccess(true)
  // A staff session cannot use the retired per-order command endpoint.
  const retired = await staff.request.patch(baseURL + "/api/admin/dine-in/orders/00000000-0000-4000-8000-000000000001", {
    headers: { origin: baseURL }, data: { status: "confirmed" },
  })
  assert.equal(retired.status(), 405)
  if (process.argv.includes("--accounting")) {
    assert.equal(association?.mode,"automatic")
    const { accounting } = await import("./accounting.mjs")
    await accounting({staff,customer,pool,shot,go,click,baseURL,step})
    if (capture) await finishRecordings(browser, recordings, output)
    return
  }
  step("Staff orders")
  await go(staff, "/admin/orders")
  await expect(button(staff, "Confirm order")).toBeVisible()
  const ticket = staff
    .getByRole("listitem")
    .filter({ hasText: "Shakshuka" })
    .first()
  for (const text of ["Olives", "Mint tea", "19 TND"])
    await expect(ticket).toContainText(text)
  await expect(ticket).toContainText("Table 5")
  if(association?.mode==="automatic") await expect(ticket).toContainText("Sam Olive")
  await amount(ticket, "14.800")
  await shot(staff, "06-queue")
  await click(staff, "Confirm order")
  await expect(button(staff, "Start preparing")).toBeVisible()
  await shot(staff, "07-confirm")
  await click(staff, "Start preparing")
  await click(staff, "Mark as done")
  step("Status")
  await expect(button(staff, "Mark as done")).toHaveCount(0)
  await go(customer, entry)
  await click(customer, "Orders")
  await expect(dialog(customer)).toContainText("Order complete")
  await amount(dialog(customer), "19")
  await shot(customer, "08-status")
  step("Second order")
  await customer.keyboard.press("Escape")
  await tea(customer)
  await click(customer, /Cart/)
  await amount(dialog(customer), "4.200")
  if (rewards && process.argv.includes("--later")) {
    await click(customer,/Choose reward/)
    await customer.getByRole("button", { name: /Apply.*Any one dish/ }).click()
    await expect(dialog(customer).getByText(/After reward/).first()).toContainText(/(?<![\d.])0 TND/)
  }
  await shot(customer, "09-second")
  const received = await realtime?.nextTicket(staff, first[0].visit_id)
  const lost = process.argv.includes("--lost-order")
  let frozen
  const order = lost ? await new Promise((resolve,reject) => {
    customer.route("**/api/dine-in/orders", async route => {
      try {
        frozen = route.request()
        const result = await route.fetch()
        assert.equal(result.status(),201)
        await route.abort()
        resolve(result)
      } catch(error) { reject(error) }
    },{times:1}).then(()=>click(customer,"Place dine-in order")).catch(reject)
  }) : await responseFor(customer, baseURL + "/api/dine-in/orders", () =>
    click(customer, "Place dine-in order"))
  const originalTag = lost ? order.headers()["x-clickmenu-visit"] : await order.headerValue("x-clickmenu-visit")
  assert.ok(/^[a-f0-9]{64}$/.test(originalTag))
  if (!lost) {
  await expect(
    customer.getByRole("heading", { name: "Order received" })
  ).toBeVisible()
  await click(customer, "I saved the tracking link")
  await expect(dialog(customer)).toContainText("Retry details were removed")
  await customer.keyboard.press("Escape")
  }
  verifyCounts(2, 0, 0)
  const second = (
    await pool.query(
      "SELECT visit_id,total_millimes::int AS amount FROM dine_in_orders WHERE status='pending'"
    )
  ).rows
  assert.ok(
    second.length === 1 &&
      second[0].visit_id === first[0].visit_id &&
      second[0].amount === teaPrice
  )
  step("Second ticket")
  if (received) await received()
  else await go(staff, "/admin/orders")
  await amount(
    staff.getByRole("listitem").filter({ hasText: "Mint tea" }).first(),
    "4.200"
  )
  await click(staff, "Confirm order")
  await click(staff, "Start preparing")
  await click(staff, "Mark as done")
  await expect(button(staff, "Mark as done")).toHaveCount(0)
  const third = process.argv.includes("--third")
  if (third) {
    await click(customer,"Orders")
    await customer.keyboard.press("Escape")
    await expect(item(customer,"Mint tea")).toBeVisible()
    await tea(customer)
    await click(customer,/Cart/)
    await expect(button(customer,"Place dine-in order")).toBeEnabled()
    await shot(customer,"round-three")
    await click(customer,"Place dine-in order")
    await expect(customer.getByRole("heading",{name:"Order received"})).toBeVisible()
    assert.equal((await pool.query("SELECT FROM dine_in_orders WHERE visit_id=$1",[first[0].visit_id])).rowCount,3)
    assert.equal((await pool.query("SELECT FROM reward_holds WHERE visit_id=$1",[first[0].visit_id])).rowCount,1)
    await go(staff,"/admin/orders")
    for(const action of ["Confirm order","Start preparing","Mark as done"]) await click(staff,action)
    await expect(button(staff,"Mark as done")).toHaveCount(0)
  }
  // Park the submitting tab across settlement. A second tab on the same
  // device observes payment, while the original misses the entire vacancy.
  const parked = customer
  await parked.evaluate(() => {
    Object.defineProperty(navigator, "onLine", { configurable: true, value: false })
    dispatchEvent(new Event("offline"))
  })
  customer = await parked.context().newPage()
  recordVideoPage(customer,"bill")
  customer.on("request", req => {
    if (req.method() === "POST") posts.push(new URL(req.url()).pathname)
  })
  if (!lost && !third) {
  step("Request bill")
  const bill = await responseFor(customer,baseURL + "/api/dine-in/context", () => go(customer, entry))
  assert.ok(await bill.headerValue("x-clickmenu-visit") === originalTag)
  await click(customer, "Bill")
  await amount(dialog(customer), "23.200")
  await click(customer, "Request bill")
  await expect(dialog(customer)).toContainText("Bill requested")
  verifyCounts(2, 1, 0)
  await expect(dialog(customer).getByRole("heading", { level: 3 })).toHaveCount(
    2
  )
  await shot(customer, "10-bill")
  }
  if(association?.mode==="cashier") {
    step("Open membership card")
    const card = await open(false,"card")
    await association.login(card,shot)
    await card.close()
  }
  step("Settle")
  await go(staff, "/admin/tables")
  await staff.locator("[data-service-table]").press("Enter")
  await expect(button(staff, process.argv.includes("--sole") ? "Close fully discounted bill" : "Card")).toBeVisible({ timeout: 18000 })
  await amount(dialog(staff), third ? "27.400" : "23.200")
  await expect(dialog(staff)).toContainText("Shakshuka")
  await expect(
    dialog(staff).getByText("Mint tea", { exact: true })
  ).toHaveCount(third ? 3 : 2)
  assert.equal((await pool.query("SELECT id FROM payments")).rowCount, 0)
  const lookupPayment = association?.mode === "lookup"
  if (lookupPayment) await expect(button(staff,"Add a member")).toBeVisible()
  else if(association) await association.review({staff,shot,click,button,baseURL})
  else await expect(staff.locator("[data-visit-member]")).toHaveCount(0)
  await shot(staff, "11-settle")
  if (rewards) {
    await rewards.redeem(staff,pool,shot,click)
    if (lost && process.argv.includes("--interrupt")) {
      const expected = await order.json()
      await go(customer, entry)
      await click(customer, process.argv.includes("--voucher") ? /Bill fully discounted/ : /Payment received/)
      await rewards.interruptRestart(customer, expected, shot, click, pool)
      if (capture) await finishRecordings(browser, recordings, output)
      return
    }
    if (lost) {
      const expected = await order.json()
      const retry = (body, cookie=originalProof) => parked.request.post(frozen.url(),{
        headers: { origin: baseURL, cookie, "idempotency-key": frozen.headers()["idempotency-key"] }, data:body })
      assert.equal((await retry(frozen.postDataJSON(),"unrelated=1")).status(),409)
      for(let i=0;i<2;i++) {
        const recovered=await retry(frozen.postDataJSON())
        assert.equal(recovered.status(),200)
        const actual=await recovered.json()
        assert.ok(actual.orderId===expected.orderId && actual.trackingToken===expected.trackingToken)
      }
      assert.equal((await retry({...frozen.postDataJSON(),notes:"different"})).status(),409)
      assert.equal((await pool.query("SELECT FROM dine_in_orders")).rowCount,2)
      await go(customer,entry)
      await click(customer,/Bill fully discounted/)
      await expect(dialog(customer)).not.toContainText("Payment received")
      await expect(button(customer,"Retry the same order")).toBeVisible({timeout:5000})
      const replay=await responseFor(customer,baseURL+"/api/dine-in/orders",()=>click(customer,"Retry the same order"))
      assert.equal(replay.status(),200)
      const link=dialog(customer).locator('a[href*="/track/"]')
      await expect(link).toBeVisible()
      assert.ok((await link.getAttribute("href"))==="/track/"+expected.orderId+"#"+expected.trackingToken)
      assert.equal((await pool.query("SELECT FROM dine_in_orders")).rowCount,2)
      await shot(customer,"discounted-recovery")
    }
    await go(staff,"/admin/history")
    await staff.locator("[data-visit]").click()
    await expect(dialog(staff)).toContainText(campaignIssued ? "Offer" : process.argv.some(flag=>["--remove","--unpaid"].includes(flag)) ? "23.200" : ["--library", "--direct", "--voucher", "--later","--mutate"].some(flag => process.argv.includes(flag)) ? "Gift" : "Birthday gift")
    await shot(staff,"reward-history")
    if (!third && !process.argv.some(k=>["--mutate","--unpaid","--cycle"].includes(k))) {
      const cost=process.argv.includes("--library")?5000:process.argv.includes("--remove")?0:process.argv.includes("--voucher")?23200:process.argv.includes("--direct")?3480:process.argv.includes("--later")?4200:6800
      await checkOverview(23200-cost,cost)
    }
    if(campaignIssued)assert.equal((await pool.query("select from visit_settlements s join issued_rewards r on r.id=s.award where r.origin='campaign' and r.reward<>'c' and live_award(r.id)='spent'")).rowCount,1)
    async function campaignResult(redeemed,cost){
      const response=await staff.request.post(baseURL+"/api/admin/club/campaigns",{headers:{origin:baseURL},data:{action:"list",q:"Holiday lunch"}})
      assert.equal(response.status(),200)
      const {rows}=await response.json()
      assert.equal(rows.length,1)
      const row=rows[0]
      assert.deepEqual([row.total,row.issued,row.redeemed,Number(row.cost)],[1,1,redeemed,cost])
    }
    if(campaignIssued)await campaignResult(1,process.argv.includes("--library")?5000:23200)
    if(process.argv.includes("--admin-issued")){
      await go(staff,"/admin/club")
      await staff.getByRole("button",{name:"Customers",exact:true}).click()
      await staff.getByText("Sam Olive",{exact:true}).click()
      await staff.getByRole("button",{name:"Visits",exact:true}).click()
      if(process.argv.includes("--library")) await expect(staff.getByText("18.200 TND",{exact:true}).first()).toBeVisible()
      else await expect(staff.getByText(/Fully discounted/)).toBeVisible()
      await staff.locator("main details summary").first().click()
      await expect(staff.getByText("23.200 TND").first()).toBeVisible()
      await shot(staff,"crm-redeemed")
      await click(staff,"Reward history")
      const link = button(staff,"View visit")
      await expect(link).toHaveCount(1)
      await link.press("Enter")
      const exact = staff.locator("details[open] [data-matched-visit]")
      await expect(exact).toBeFocused()
      const {rows:[settlement]} = await pool.query("select visit_id,award from visit_settlements where award is not null")
      await expect(exact).toContainText("#" + settlement.visit_id.slice(0,8))
      await expect(staff.locator("main details[open]")).toContainText("23.200 TND")
      await click(staff,"Back to reward history")
      await expect(link).toBeFocused()
      await expect(link).toHaveAttribute("data-redemption", settlement.award)
      assert.ok(!staff.url().includes(settlement.visit_id) && !staff.url().includes(settlement.award))
      await staff.getByRole("button",{name:"Rewards",exact:true}).click()
      await staff.getByRole("button",{name:"Issuance history"}).click()
      await expect(staff.locator("tbody tr").filter({hasText:"House voucher"}).filter({hasText:"Redeemed"})).toHaveCount(1)
      await shot(staff,"reward-library-redeemed")
      if(process.argv.includes("--library")){
        const reversal=await pool.query(`insert into payment_reversals(id,payment_id,created_at,device_id,command_id,amount_millimes,reason)
          select id,id,$1,device_id,'reverse-library',amount_millimes,'fixture' from payments returning amount_millimes`,[Date.now()])
        assert.deepEqual(reversal.rows.map(r=>Number(r.amount_millimes)),[18200])
        await staff.reload()
        await staff.getByRole("button",{name:"Issuance history"}).click()
        const restored=staff.locator("tbody tr").filter({hasText:"House voucher"})
        await expect(restored).toHaveCount(1)
        await expect(restored).toContainText("Restored after reversal")
        await expect(restored).toContainText("Available rewards")
        if(campaignIssued)await campaignResult(0,0)
        await shot(staff,"reward-library-restored")
      }
    }
    const successor=await open()
    await go(successor,entry)
    await expect(item(successor,"Mint tea").getByRole("button")).toHaveCount(2)
    await expect(button(successor,/View order|Orders|Bill|Receipt/)).toHaveCount(0)
    await shot(successor,"reward-successor")
    if (process.argv.includes("--cycle")) await rewards.cycle({pool,staff,customer:parked,go,click,shot,tea})
    if (capture) await finishRecordings(browser, recordings, output)
    return
  }
  const finishLookup = lookupPayment && await association.delayLookup(staff,pool,shot)
  await click(staff, "Card")
  await expect(
    button(staff, /Record payment and close.*Table 5.*23\.200 TND.*Card/)
  ).toBeVisible()
  await click(staff, /Record payment and close.*Table 5.*23\.200 TND.*Card/)
  if (finishLookup) await finishLookup()
  step("Payment")
  if (association) {
    await expect.poll(async () => (await pool.query("SELECT id FROM payments")).rowCount).toBe(1)
    // During a longer cashier review the bill sheet can close. Open the
    // authoritative paid notification if the customer is back at the menu.
    if (association.mode !== "automatic") {
      const notice = button(customer,/Payment received/)
      const heading = customer.getByRole("heading",{name:"Payment received."})
      await expect(heading.or(notice).first()).toBeVisible({timeout:35000})
      if (!await heading.isVisible()) await notice.click()
    }
  }
  await expect(
    customer.getByRole("heading", { name: "Payment received." })
  ).toBeVisible({ timeout: 35000 })
  await shot(customer, "12-paid")
  await dialog(customer).getByText("Close", { exact: true }).click()
  await expect(dialog(customer)).toBeHidden()
  verifyCounts(2, 1, 1)
  const original = await verifyLedger(pool, false)
  assert.ok(original === first[0].visit_id)
  step("History")
  await go(staff, "/admin/history")
  const record = staff.locator("[data-visit]")
  await amount(record, "23.200")
  assert.ok((await record.getAttribute("data-visit")) === original)
  await expect(record.locator("bdi").first()).toHaveText("5")
  await shot(staff, "13-history")
  await checkOverview(23200,0)
  await record.click()
  await expect(dialog(staff)).toContainText("Olives")
  const receipt = async () => {
    for (const text of [
      "Shakshuka",
      "Olives",
      "Mint tea",
      "Paid",
      "Card",
      "Closed",
      /(?<![\d.])0 TND/,
      "14.800 TND",
    ])
      await expect(dialog(staff)).toContainText(text)
    for (const label of ["Final amount", "Net collected"])
      await amount(
        dialog(staff).getByText(label, { exact: true }).locator(".."),
        "23.200"
      )
  }
  await receipt()
  await shot(staff, "14-receipt")
  step("Turnover")
  const next = await open()
  await go(next, entry)
  await expect(item(next, "Mint tea").getByRole("button")).toHaveCount(2)
  await expect(button(next, /View order|Orders|Bill|Receipt/)).toHaveCount(0)
  await shot(next, "15-fresh")
  await tea(next)
  await click(next, /View order/)
  await amount(dialog(next), "4.200")
  await expect(dialog(next).locator("article")).toHaveCount(1)
  await dialog(next).locator("textarea").fill("Synthetic private marker")
  await click(next, "Place dine-in order")
  await expect(
    next.getByRole("heading", { name: "Order received" })
  ).toBeVisible()
  const bound = (await pool.query("SELECT visit_id,source FROM visit_members")).rows
  const {rows:credits} = await pool.query("SELECT spend::int,stamps FROM loyalty_entries WHERE visit_id=$1",[first[0].visit_id])
  const stamps = 1
  assert.deepEqual(credits,bound.length?[{spend:23200,stamps}]:[])
  assert.equal((await pool.query("SELECT FROM issued_rewards")).rowCount,0)
  assert.equal((await pool.query("SELECT FROM loyalty_entries WHERE card IS NOT NULL")).rowCount,bound.length*stamps)
  assert.deepEqual((await pool.query("SELECT gross::int,discount::int,tender::int FROM visit_settlements WHERE visit_id=$1",[first[0].visit_id])).rows,
    [{gross:23200,discount:0,tender:23200}])
  assert.deepEqual(bound,association && !lookupPayment?[{visit_id:first[0].visit_id,source:association.mode}]:[])
  if (association?.mode === "automatic") {
    const history = await customer.context().newPage()
    await go(history, "/club")
    await history.locator("[data-club-visits]").click({ timeout: 10000 })
    const receipt = history.locator("[data-club-purchase]")
    await expect(receipt).toHaveCount(1)
    await expect(receipt).toContainText("Mint tea")
    await amount(receipt, "23.200")
    await expect(receipt).not.toContainText("Synthetic private marker")
    await history.close()
  }
  step("Retired proof")
  // Stop the old document's context polling before observing the navigation.
  await customer.goto("about:blank")
  const pending = await pool.query(
    "SELECT visit_id FROM dine_in_orders WHERE status='pending'"
  )
  assert.ok(pending.rows.length === 1 && pending.rows[0].visit_id !== original)
  const replacementProof = await proofFor(next, pending.rows[0].visit_id, false)
  assert.ok(replacementProof !== originalProof)
  assert.ok((await proofFor(customer, original, true)) === originalProof)
  const read = await responseFor(
    customer,
    baseURL + "/api/dine-in/context",
    () => go(customer, entry)
  )
  const sent = (await read.request().headerValue("cookie"))?.split(/;\s*/) ?? []
  assert.ok(sent.includes(originalProof) && !sent.includes(replacementProof))
  const view = await read.json()
  assert.ok(
    view.state === "other" &&
      !view.claim &&
      view.session.rounds.length === 1 &&
      !view.session.rounds[0].cancel
  )
  assert.ok(!JSON.stringify(view).includes("Synthetic private marker"))
  await expect(button(customer, "Orders")).toBeVisible()
  await click(customer, "Orders")
  await expect(dialog(customer)).toContainText("Another device")
  await amount(dialog(customer), "4.200")
  await expect(dialog(customer)).not.toContainText("Synthetic private marker")
  await expect(
    button(customer, /Cancel this order|Request bill|Cart|Receipt/)
  ).toHaveCount(0)
  await go(staff, "/admin/history")
  await expect(record).toHaveCount(1)
  assert.ok((await record.getAttribute("data-visit")) === original)
  await record.click()
  await receipt()
  verifyCounts(3, 1, 1)
  await verifyLedger(pool, true)
  assert.equal(
    (
      await pool.query(
        "SELECT id FROM dine_in_orders WHERE customer_notes=$1 AND status='pending'",
        ["Synthetic private marker"]
      )
    ).rowCount,
    1
  )
  assert.equal(count("/api/auth/login"), 1)
  assert.equal(count("/api/admin/operations"), 6)
  step("Successor pagination")
  const tag = await read.headerValue("x-clickmenu-visit")
  assert.ok(/^[a-f0-9]{64}$/.test(tag) && tag !== originalTag)
  // Retain the successor's browser cookies. All ten extra rounds use the
  // isolated application endpoints, subject to normal ownership checks.
  for (let i = 0; i < 10; i++) {
    const context = await next.request.post("/api/dine-in/context", {
      headers: { origin: baseURL }, data: { tableToken: table },
    })
    const { state, claim } = await context.json()
    assert.ok(state === "owner" && claim)
    const placed = await next.request.post("/api/dine-in/orders", {
      headers: { origin: baseURL, "idempotency-key": randomBytes(32).toString("base64url") },
      data: { tableToken: table, claim, notes: "Synthetic private marker",
        items: [{ productId: "second-test-dish", quantity: 1, optionIds: [] }] },
    })
    assert.equal(placed.status(),201)
    assert.ok(placed.headers()["x-clickmenu-visit"] === tag)
  }
  // Choose a non-first page for the first reconnect read. Do not intercept
  // the response, alter the browser credentials or supply any ownership proof.
  await parked.route("**/api/dine-in/context", route => route.continue({
    postData: JSON.stringify({ ...route.request().postDataJSON(), page: 1 }),
  }), { times: 1 })
  const resumed = await responseFor(parked,baseURL + "/api/dine-in/context", () =>
    parked.evaluate(() => {
      delete navigator.onLine
      dispatchEvent(new Event("online"))
    }))
  const successor = await resumed.json()
  assert.ok(await resumed.headerValue("x-clickmenu-visit") === tag)
  assert.ok(successor.state === "other" && !successor.claim && successor.session.page === 1 &&
    successor.session.count === 11 && successor.session.rounds.length === 1 &&
    !successor.session.rounds[0].cancel && !successor.session.rounds[0].trackingOrderId)
  assert.ok(!JSON.stringify(successor).includes("Synthetic private marker"))
  await expect(parked.locator("nav.fixed button")).toHaveCount(2)
  await click(parked,"Orders")
  await expect(dialog(parked).locator("article")).toHaveCount(1)
  await expect(button(parked,/Cancel this order|Request bill|Cart|Receipt/)).toHaveCount(0)
  await click(parked,"Earlier")
  await expect(dialog(parked).locator("article")).toHaveCount(10)
  await expect(dialog(parked).locator("a[href*='/track/'],article button")).toHaveCount(0)
  await expect(parked.locator("nav.fixed button")).toHaveCount(2)
  if (association?.mode==="automatic") {
    await go(customer,"/club")
    await expect(customer.getByText("Lifetime qualifying spend")).toBeVisible()
    await expect(customer.locator("main")).toContainText("23.200")
    await expect(customer.getByText("Stamp card",{exact:true})).toHaveCount(stamps)
    if(stamps) await expect(customer.getByText(process.argv.includes("--stamps") ? "1 / 5" : "1 / 10",{exact:true})).toBeVisible()
    await customer.getByText("Lifetime qualifying spend").scrollIntoViewIfNeeded()
    await shot(customer,process.argv.includes("--stamps")?"member-five":"member-ten")
  }
  if (realtime && process.argv.includes("--expiry")) {
    step("Staff grant lifetime")
    const peer = await open(true,"staff-expiry")
    await realtime.monitor(peer)
    await go(peer, "/admin/login")
    await peer.locator("input[type=password]").fill(password)
    await responseFor(peer, baseURL + "/api/auth/login", () => click(peer, "Sign in"))
    await peer.waitForURL("**/admin/tables")
    await Promise.all([peer,staff].map(p => go(p,"/admin/orders")))
    await realtime.expiry(staff,peer)
  }
  if (trackingLink) {
    const { trackingJourneys } = await import("./tracking-lifecycle.mjs")
    await trackingJourneys(browser, baseURL, customer, trackingLink)
  }
  if (capture) await finishRecordings(browser, recordings, output)
  console.log(
    "Paid visit: 2 orders, 1 bill request, 1 card payment, 23200 millimes. Fresh visit: 11 pending orders across two pages."
  )
}

// Independent expectations in millimes. No catalog or API reads feed these totals.
const eggs = 6800 + 600
const teaPrice = 4200
const roundOne = eggs * 2 + teaPrice
const total = roundOne + teaPrice

async function verifyLedger(pool, afterReuse) {
  const { rows: orders } =
    await pool.query(`SELECT visit_id, table_id, table_label_snapshot, status, total_millimes::int AS amount
    FROM dine_in_orders ORDER BY created_at,id`)
  assert.equal(orders.length, afterReuse ? 3 : 2)
  const first = orders[0].visit_id
  assert.ok(
    first &&
      orders.every(
        (o) =>
          o.table_id === orders[0].table_id && o.table_label_snapshot === "5"
      )
  )
  assert.ok(orders[1].visit_id === first)
  assert.deepEqual(
    orders.slice(0, 2).map((o) => [o.status, o.amount]),
    [
      ["completed", roundOne],
      ["completed", teaPrice],
    ]
  )
  if (afterReuse)
    assert.ok(
      orders[2].visit_id &&
        orders[2].visit_id !== first &&
        orders[2].amount === teaPrice &&
        orders[2].status === "pending"
    )
  const { rows: visits } = await pool.query(
    "SELECT id,state,closed_at,requested_at FROM table_visits"
  )
  assert.equal(visits.length, afterReuse ? 2 : 1)
  const closed = visits.find((v) => v.id === first)
  assert.ok(
    closed?.state === "closed" &&
      closed.requested_at &&
      Number(closed.closed_at) >= Number(closed.requested_at)
  )
  if (afterReuse)
    assert.ok(
      visits.some((v) => v.id === orders[2].visit_id && v.state === "open")
    )
  const { rows: lines } = await pool.query(
    `SELECT product_name_snapshot AS name,quantity,unit_price_millimes::int AS unit,
    line_subtotal_millimes::int AS amount,option_snapshots AS options FROM dine_in_order_items WHERE visit_id=$1 ORDER BY unit_price_millimes`,
    [first]
  )
  assert.deepEqual(
    lines.map((l) => [
      l.name,
      l.quantity,
      l.unit,
      l.amount,
      l.options.map((o) => [o.name, o.priceAdjustmentMillimes]),
    ]),
    [
      ["Mint tea", 1, teaPrice, teaPrice, []],
      ["Mint tea", 1, teaPrice, teaPrice, []],
      ["Shakshuka", 2, eggs, 2 * eggs, [["Olives", 600]]],
    ]
  )
  const { rows: payments } = await pool.query(
    "SELECT visit_id,amount_millimes::int AS amount,method FROM payments"
  )
  assert.ok(
    payments.length === 1 &&
      payments[0].visit_id === first &&
      payments[0].method === "card" &&
      payments[0].amount === total
  )
  assert.equal(
    (await pool.query("SELECT * FROM payment_reversals")).rowCount,
    0
  )
  const { rows: allocated } = await pool.query(
    `SELECT quantity,unit_millimes::int AS unit,total_millimes::int AS amount
    FROM payment_items WHERE visit_id=$1 ORDER BY unit_millimes`,
    [first]
  )
  assert.deepEqual(
    allocated,
    lines.map(({ quantity, unit, amount }) => ({ quantity, unit, amount }))
  )
  return first
}
