import assert from "node:assert/strict"
import { expect as base } from "@playwright/test"
const expect = base.configure({ timeout: 30000 })

export async function seedRewards(pool) {
  if (process.argv.includes("--sole")) {
    await pool.query(`INSERT INTO reward_versions(id,definition,version,kind,value,days) VALUES ('f','f',1,'fixed',30000,7);
      INSERT INTO issued_rewards(id,member_id,reward,created_at,starts,expires_at,zone,origin,source)
      VALUES ('f','fixture','f',1,1,4102444800000,'Africa/Tunis','manual','only')`)
    return
  }
  await pool.query(`INSERT INTO reward_versions(id,definition,version,kind,value,target,days) VALUES
    ('p','p',1,'percent',1500,NULL,7),('f','f',1,'fixed',30000,NULL,7),
    ('d','d',1,'dish',NULL,'test-dish',7),('c','c',1,'category',NULL,'test-category',7),
    ('a','a',1,'choice',NULL,NULL,7);
    UPDATE members SET birthday=(current_date-interval '24 years')::date WHERE id='fixture';
    INSERT INTO birthday_policies(id,reward,prior,following) VALUES ('global','d',1,1);
    INSERT INTO issued_rewards(id,member_id,reward,created_at,starts,expires_at,zone,origin,source)
      SELECT id,'fixture',id,1,extract(epoch FROM now()-interval '1 day')*1000,extract(epoch FROM now()+interval '5 days')*1000,'Africa/Tunis',
        CASE WHEN id='c' THEN 'campaign' ELSE 'manual' END,id FROM reward_versions WHERE id<>'d'`)
  if (process.argv.includes("--visual")) {
    await pool.query(`INSERT INTO reward_versions(id,definition,version,kind,value,days,labels)
      VALUES ('long','long',1,'fixed',987654321,2,'{"en":"Café Olive • عرض خاص ٢٠٢٦ • Un cadeau de la maison","ar":"هدية خاصة لأعضاء النادي • Café Olive ١٢٣٤٥٦٧٨٩ • ضيافة المطعم","fr":"Offre exceptionnelle pour les membres du club • الزيتون ٢٠٢٦"}');
      INSERT INTO issued_rewards(id,member_id,reward,created_at,starts,expires_at,zone,origin,source)
      VALUES('long','fixture','long',1,1,4102444800000,'Africa/Tunis','manual','long')`)
    await pool.query(
      "UPDATE members SET full_name='Sam Olive Ben Youssef · سام الزيتون 123' WHERE id='fixture'"
    )
  }
  if (process.argv.includes("--cycle")) {
    await pool.query(`INSERT INTO loyalty_policies(id,goal,reward) VALUES ('cycle',1,'p');
      INSERT INTO tier_versions(id,policy,rank,threshold,bps)
        SELECT 'cycle'||id,'cycle',rank,threshold,bps FROM tier_versions WHERE policy='initial';
      UPDATE club_settings SET policy='cycle',revision=revision+1`)
  }
}
export async function portal(page, shot, go, baseURL) {
  for (const [l, width] of [
    ["ar", 320],
    ["fr", 375],
    ["en", 430],
    ["ar", 768],
    ["fr", 1024],
    ["en", 1280],
    ["en", 1440],
    ["en", 390],
  ]) {
    await page.context().addCookies([{ name: "clickmenu-language", value: l, url: baseURL }])
    await page.setViewportSize({ width, height: 844 })
    await page.emulateMedia({ colorScheme: l === "ar" ? "dark" : "light" })
    await go(page, "/club")
    const wallet = page.locator("[data-wallet]")
    await expect(wallet.locator("details")).toHaveCount(process.argv.includes("--visual") ? 6 : 5)
    const first = wallet.locator("summary").first()
    await first.focus()
    await page.keyboard.press("Enter")
    await expect(wallet.locator("details[open]")).toHaveCount(1)
    await wallet.evaluate((el) => el.scrollIntoView({ block: "start", behavior: "instant" }))
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await shot(page, "wallet-" + l + "-" + width)
  }
}
async function walletRequest(page, payload) {
  return page.evaluate(async (data) => {
    const response = await fetch("/api/club/wallet", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    })
    return { status: response.status, data: await response.json() }
  }, payload)
}

async function tabs(page, pool, body, recordVideoPage, entry, shot) {
  const peer = await page.context().newPage()
  recordVideoPage(peer, "peer")
  await peer.goto(entry)
  const read = { ...body, award: undefined }
  const draft = async () => (await walletRequest(peer, read)).data.draft
  const remove = (previous) => ({ ...body, previous, award: null })
  const rival = { ...body, award: "f", discount: 19000 }
  const compete = async (left, right) => {
    const result = await Promise.all([walletRequest(page, left), walletRequest(peer, right)])
    assert.deepEqual(result.map((x) => x.status).sort(), [200, 409])
    const stored = (await pool.query("SELECT token FROM reward_holds")).rows
    const winner = result.find((x) => x.status === 200).data.draft
    assert.ok(stored.length === (winner ? 1 : 0) && stored[0]?.token === winner?.token)
  }
  await page.getByRole("button", { name: "Remove selection" }).click()
  await expect(page.locator("[data-selected-reward]")).toHaveCount(0)
  await shot(page, "removed")
  const { randomBytes, createHash } = await import("node:crypto")
  const context = peer.context()
  const original = (await context.cookies()).find((c) => c.name === "cm-member")
  assert.ok(original)
  await context.clearCookies({ name: original.name })
  try {
    assert.equal((await walletRequest(peer, body)).status, 401)
    const value = randomBytes(32).toString("base64url")
    await pool.query(
      "INSERT INTO members(id,created_at,email,email_key,full_name,phone,birthday,language,code,updated_at) VALUES ('peer',1,'peer@example.org','peer@example.org','Peer','12345679','2000-01-01','en','BCDEFGHJ',1)"
    )
    await pool.query(
      "INSERT INTO member_sessions(token_digest,member_id,created_at,expires_at) VALUES($1,'peer',$2,$3)",
      [
        createHash("sha256")
          .update("member-session:" + value)
          .digest("hex"),
        Date.now(),
        Date.now() + 60000,
      ]
    )
    await context.addCookies([{ ...original, value }])
    assert.equal((await walletRequest(peer, body)).status, 409)
    assert.equal((await pool.query("SELECT FROM reward_holds")).rowCount, 0)
  } finally {
    await context.addCookies([original])
  }
  await pool.query(
    "INSERT INTO reward_holds(award,member_id,token,draft,created_at,lease_end) VALUES ('p','fixture',gen_random_uuid(),'{}',1,2)"
  )
  await compete(body, rival)
  let previous = (await draft()).token
  await compete({ ...body, previous }, { ...rival, previous })
  previous = (await draft()).token
  await compete(remove(previous), { ...rival, previous })
  const last = await draft()
  if (last) assert.equal((await walletRequest(peer, remove(last.token))).status, 200)
  // Release wins while the other tab has already sent its frozen request.
  const pending = (await walletRequest(peer, body)).data.draft
  const sent = Promise.withResolvers(),
    release = Promise.withResolvers()
  await peer.route(
    "**/api/dine-in/orders",
    async (route) => {
      sent.resolve()
      await release.promise
      await route.continue()
    },
    { times: 1 }
  )
  const { claim, tableToken, account, items } = body
  const order = (hold) =>
    peer.evaluate(
      async (data) =>
        (
          await fetch("/api/dine-in/orders", {
            method: "POST",
            headers: { "Content-Type": "application/json", "Idempotency-Key": data.key },
            body: JSON.stringify(data.payload),
          })
        ).status,
      { key: randomBytes(32).toString("base64url"), payload: { claim, tableToken, account, items, hold } }
    )
  const response = order(pending.token)
  try {
    await sent.promise
    assert.equal((await walletRequest(page, remove(pending.token))).status, 200)
  } finally {
    release.resolve()
  }
  assert.equal(await response, 400)
  assert.equal((await pool.query("SELECT FROM dine_in_orders")).rowCount, 0)
  // The browser missed a successful server mutation. It must require explicit review.
  await peer.close()
  await page.bringToFront()
  await page.getByRole("button", { name: /Choose reward/ }).click()
  await page.route(
    "**/api/club/wallet",
    async (route) => {
      assert.equal((await route.fetch()).status(), 200)
      await route.abort()
    },
    { times: 1 }
  )
  await page.getByRole("button", { name: /Apply.*15%/ }).click()
  await expect(page.locator("[data-cart-wallet]")).toContainText("Check your selection again")
  await expect(page.getByRole("button", { name: "Place dine-in order" })).toBeDisabled()
  await shot(page, "wallet-lost")
  const held = (await pool.query("SELECT FROM reward_holds WHERE award='p'")).rowCount
  assert.equal(held, 1)
  await page.locator("[data-cart-wallet]").getByRole("button", { name: "Refresh" }).click()
  await expect(page.locator("[data-selected-reward]")).toContainText("15%")
  await page.locator("[data-cart-wallet] [aria-expanded=true]").click()
  await shot(page, "wallet-restored")
  await page.reload()
  await page.getByRole("button", { name: /View order/ }).click()
  await expect(page.locator("[data-selected-reward]")).toContainText("15%")
  console.log("PASS concurrent selections, replacement, release and lost wallet acknowledgement")
}

async function catalogChanges(pool, submitted, check) {
  const [{ payload }] = (await pool.query("SELECT payload FROM restaurant_catalogs WHERE id=1")).rows
  const save = (data) =>
    pool.query(
      "UPDATE restaurant_catalogs SET payload=$1,revision=revision+1,price_reviewed_revision=revision+1 WHERE id=1",
      [data]
    )
  const unrelated = JSON.parse(payload)
  unrelated.settings.tagline = "Independently revised"
  await save(unrelated)
  await save(payload)
  const changes = [
    (c) => c.items[0].price++,
    (c) => c.items[0].options[0].price++,
    (c) => (c.items[0].available = false),
    (c) => {
      c.categories.push({ ...c.categories[0], id: "other" })
      c.items[0].category = "other"
    },
    (c) => {
      c.categories[0].id = "other"
      for (const item of c.items) item.category = "other"
    },
    (c) => c.items.shift(),
  ]
  for (const change of changes) {
    const c = JSON.parse(payload)
    change(c)
    try {
      await save(c)
      await check()
    } finally {
      await save(payload)
    }
  }
  assert.equal((await pool.query("SELECT FROM reward_targets WHERE retired")).rowCount, 2)
  assert.equal(
    (await pool.query("SELECT FROM reward_holds WHERE (visit_id IS NOT NULL)=$1", [submitted])).rowCount,
    1
  )
}

export async function retireSubmitted(pool, page, shot) {
  await catalogChanges(pool, true, async () => {
    assert.equal((await pool.query("SELECT FROM reward_holds WHERE visit_id IS NOT NULL")).rowCount, 1)
  })
  await shot(page, "protected-receipt")
}

export async function select(page, shot, pool, recordVideoPage, entry) {
  await expect(page.getByRole("button", { name: /Choose reward/ })).toHaveCount(1, { timeout: 3000 })
  await expect(page.getByRole("button", { name: /Apply/ })).toHaveCount(0)
  if (process.argv.includes("--sole")) {
    await page.getByRole("button", { name: /Choose reward/ }).click()
    await page.getByRole("button", { name: /Apply.*30.000/ }).click()
    await expect(page.locator("[data-selected-reward]")).toContainText("19.000")
    return
  }
  for (const [label, name] of [
    [/Apply.*15%/, "percent"],
    [/Apply.*30.000/, "voucher"],
    [/Apply.*One dish from/, "category"],
    [/Apply.*Any one dish/, "choice"],
    [process.argv.includes("--mutate") ? /Apply.*Any one dish.*Shakshuka/ : /Apply.*Birthday/, "birthday"],
  ]) {
    if (name === "choice" && process.argv.includes("--mutate")) continue
    const trigger = page.getByRole("button", { name: /Choose reward|^Change$/ }).first()
    await trigger.focus()
    await page.keyboard.press("Enter")
    if (name === "percent") await shot(page, "chooser")
    const button = page.getByRole("button", { name: label }).first()
    const posted = page.waitForRequest((r) => r.url().endsWith("/api/club/wallet") && r.postDataJSON().award)
    if (name === "percent" && process.argv.includes("--race")) {
      const gate = Promise.withResolvers()
      let early = false
      await page.route("**/api/club/wallet", async (route) => {
        if (route.request().postDataJSON().award) {
          await gate.promise
          await route.continue()
        } else {
          early = true
          await route.continue()
        }
      })
      await button.click()
      await posted
      await page.evaluate(() => {
        window.dispatchEvent(new Event("focus"))
        document.dispatchEvent(new Event("visibilitychange"))
      })
      await shot(page, "selection-pending")
      const interrupted = early
      gate.resolve()
      assert.equal(interrupted, false)
    } else await button.click()
    const body = (await posted).postDataJSON()
    const chosen = page.locator("[data-selected-reward]").filter({ hasText: "Selected" })
    await expect(chosen).toHaveCount(1)
    await expect(trigger).toBeFocused()
    await expect(page.locator("[data-cart-wallet]")).toHaveAttribute("aria-busy", "false")
    if (name === "percent") await page.unroute("**/api/club/wallet")
    if (name === "birthday") {
      const row = page.locator("[data-reward-line]")
      for (const amount of ["6.800", "1.200", "8.000"]) await expect(row).toContainText(amount)
    }
    await chosen.scrollIntoViewIfNeeded()
    await shot(page, "cart-" + name)
    if (name === "percent" && process.argv.includes("--tabs"))
      await tabs(page, pool, body, recordVideoPage, entry, shot)
    if (name === "category") {
      const [{ token }] = (await pool.query("SELECT token FROM reward_holds WHERE award='c'")).rows
      const send = (payload) => walletRequest(page, payload)
      // A stale tab or invalid replacement must not destroy the valid selection.
      assert.equal((await send(body)).status, 409)
      assert.equal((await send({ ...body, previous: token, discount: 1 })).status, 409)
      const missing = { ...body, previous: token, items: [{ ...body.items[0], productId: "retired-dish" }] }
      assert.equal((await send(missing)).status, 409)
      assert.equal((await send({ ...missing, items: [] })).status, 400)
      const read = { ...body, award: undefined }
      assert.equal((await send(read)).data.draft.token, token)
      // A retired target must still expose the handle for explicit replacement.
      if (process.argv.includes("--mutate")) {
        await catalogChanges(pool, false, async () => {
          const res = await send({ ...body, previous: token })
          assert.ok([409, 400].includes(res.status))
          assert.equal((await send(read)).data.draft.token, token)
        })
        await page.evaluate(() => window.dispatchEvent(new Event("focus")))
        await expect(page.locator("[data-cart-wallet]")).toContainText("Check your selection again")
        await shot(page, "catalog-review")
      } else if (!process.argv.includes("--catalog"))
        await pool.query("UPDATE reward_targets SET retired=true WHERE reward='c'")
      else continue
      const changed = (await send(read)).data
      assert.equal(changed.awards.find((a) => a.id === "c").state, "target")
      assert.equal(changed.draft?.token, token)
    }
  }
  await expect(page.getByText(/After reward/).first()).toContainText("12.200")
  if (process.argv.includes("--visual")) {
    for (const [language, width] of [
      ["ar", 320],
      ["fr", 375],
      ["en", 390],
    ]) {
      await page
        .context()
        .addCookies([{ name: "clickmenu-language", value: language, url: new URL(page.url()).origin }])
      await page.setViewportSize({ width, height: 844 })
      await page.emulateMedia({ colorScheme: language === "ar" ? "dark" : "light" })
      await page.goto(entry)
      await page.getByRole("button", { name: /View order|Voir la commande|عرض الطلب/ }).tap()
      const wallet = page.locator("[data-cart-wallet]")
      await expect(wallet.locator("[data-selected-reward]")).toBeVisible()
      if (language === "fr") await page.evaluate(() => (document.documentElement.style.zoom = "125%"))
      if (language === "ar") await expect(page.locator("html")).toHaveAttribute("dir", "rtl")
      await shot(page, "benefit-" + language)
      const toggle = wallet.locator("[aria-expanded]")
      await toggle.tap()
      await expect(wallet.locator("[aria-pressed=true]")).toHaveCount(1)
      assert.ok(await wallet.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
      await shot(page, "chooser-" + language)
      await toggle.tap()
    }
  }
}
export async function redeem(staff, pool, shot, click) {
  const sheet = staff.locator('[data-slot="sheet-content"]')
  await expect(sheet).toContainText("Customer selection")
  const gross = process.argv.includes("--third") ? 27400 : 23200
  const later = process.argv.includes("--later")
  const sole = process.argv.includes("--sole")
  await expect(sheet).toContainText(
    sole ? "0.000" : later ? (gross === 27400 ? "23.200" : "19.000") : "16.400"
  )
  await shot(staff, "review-customer")
  const remove = process.argv.includes("--remove")
  if (remove) {
    if (sole) await expect(sheet.getByRole("radio")).toHaveCount(2)
    else await sheet.getByRole("radio", { name: /15%/ }).check()
    await expect(sheet.getByRole("radio", { name: /No benefit/ })).toHaveCount(1, { timeout: 3000 })
    await sheet.getByRole("radio", { name: /No benefit/ }).check()
    await shot(staff, "no-benefit")
  }
  const free = process.argv.includes("--voucher")
  const direct = process.argv.includes("--direct")
  if (direct) await pool.query("DELETE FROM member_sessions WHERE member_id='fixture'")
  if (free || direct) {
    await sheet.getByRole("radio", { name: free ? /30.000/ : /15%/ }).check()
    await shot(staff, "staff-alternative")
  }
  const unpaid = process.argv.includes("--unpaid")
  if (unpaid) {
    await sheet.locator("summary").filter({ hasText: "Close unpaid" }).click()
    await sheet.getByRole("textbox").fill("Guest departed")
    await click(staff, "Close unpaid")
  } else await click(staff, free ? "Close fully discounted bill" : "Card")
  const panel = staff.locator('[data-slot="dialog-content"]')
  await expect(panel).toBeVisible()
  await shot(staff, "reward-confirm")
  await staff.route(
    "**/api/admin/settlement",
    async (route) => {
      if (remove) {
        const data = route.request().postDataJSON()
        assert.ok(data.remove)
        delete data.remove
        assert.equal((await route.fetch({ postData: data })).status(), 409)
      }
      if (unpaid || remove) {
        await pool.query(
          "CREATE TRIGGER fixture_failure AFTER INSERT ON visit_settlements FOR EACH ROW EXECUTE FUNCTION preserve_history()"
        )
        try {
          const failed = await route.fetch()
          assert.ok(!failed.ok())
          assert.equal((await pool.query("SELECT FROM visit_settlements")).rowCount, 0)
          assert.equal((await pool.query("SELECT FROM reward_holds WHERE visit_id IS NOT NULL")).rowCount, 1)
          assert.equal(
            (await pool.query("SELECT FROM visit_tables WHERE released_at IS NOT NULL")).rowCount,
            0
          )
        } finally {
          await pool.query("DROP TRIGGER fixture_failure ON visit_settlements")
        }
      }
      const result = await route.fetch()
      assert.ok(result.ok(), String(result.status()))
      await route.abort()
    },
    { times: 1 }
  )
  await panel.getByRole("button").last().click()
  await expect(sheet).toContainText("Settlement unconfirmed")
  await shot(staff, "reward-recovery")
  await click(staff, "Retry confirmation")
  await expect(sheet).toContainText("Session closed")
  await shot(staff, "reward-closed")
  const tender = unpaid ? 0 : remove ? 23200 : free ? 0 : direct ? 19720 : later ? gross - 4200 : 16400
  assert.deepEqual(
    (
      await pool.query(`SELECT kind,unresolved::int,gross::int,discount::int,tender::int,
    (SELECT count(*)::int FROM reward_holds) holds,(SELECT count(*)::int FROM payments) payments,
    (SELECT count(*)::int FROM reward_events WHERE action='redeem') uses,
    (SELECT count(*)::int FROM visit_tables WHERE released_at IS NOT NULL) releases,
    (SELECT count(*)::int FROM command_receipts WHERE operation='staff.settle') receipts,
    (SELECT count(*)::int FROM settlement_lines WHERE selected_unit=1) units
    FROM visit_settlements`)
    ).rows,
    [
      {
        gross,
        kind: unpaid ? "unpaid" : free ? "discounted" : "paid",
        unresolved: unpaid ? gross : 0,
        discount: unpaid ? 0 : gross - tender,
        tender,
        holds: 0,
        payments: +!!tender,
        uses: +(!unpaid && !remove),
        releases: 1,
        receipts: 1,
        units: +(!unpaid && !remove && !free && !direct),
      },
    ]
  )
  if (unpaid || remove) {
    assert.deepEqual(
      (
        await pool.query("SELECT live_award(id) state FROM issued_rewards WHERE origin=$1", [
          sole ? "manual" : "birthday",
        ])
      ).rows,
      [{ state: "available" }]
    )
    if (unpaid)
      assert.equal((await pool.query("SELECT FROM loyalty_entries WHERE spend<>0 OR stamps<>0")).rowCount, 0)
  }
  if (later) {
    const { rows } =
      await pool.query(`SELECT s.award, i.product_name_snapshot AS dish FROM reward_selections s
      JOIN dine_in_order_items i ON i.id=s.line_id WHERE s.action='consume'`)
    assert.deepEqual(rows, [{ award: "a", dish: "Mint tea" }])
  }
  console.log("PASS real reward selection and exact settlement replay", tender)
}

export async function cycle({ pool, staff, customer, go, click, shot, tea }) {
  assert.equal((await pool.query("SELECT id FROM issued_rewards WHERE origin='stamp'")).rowCount, 1)
  await go(customer, "/club")
  const wallet = customer.locator("[data-wallet]")
  await expect(wallet).toContainText("Completed card")
  await wallet.scrollIntoViewIfNeeded()
  await shot(customer, "cycle-award")
  // Use a fresh table token for a genuinely subsequent visit.
  const { randomUUID, randomBytes } = await import("node:crypto")
  const { createRequire } = await import("node:module")
  const { hashTableToken } = createRequire(import.meta.url)("../../features/tables/table-operations.ts")
  const token = randomBytes(32).toString("base64url")
  await pool.query(
    "INSERT INTO restaurant_tables(id,label,qr_token_hash,qr_status,created_at,updated_at) VALUES ($1,'6',$2,'active',1,1)",
    [randomUUID(), hashTableToken(token)]
  )
  await go(customer, "/t/" + token)
  await expect(customer.getByRole("button", { name: /Choose your free dish/ }).first()).toBeVisible()
  await tea(customer)
  await click(customer, /View order/)
  await click(customer, /Choose reward/)
  await click(customer, /Apply.*Completed card/)
  await expect(customer.getByText(/After reward/).first()).toContainText("3.570")
  await shot(customer, "cycle-order")
  await click(customer, "Place dine-in order")
  await expect(customer.getByRole("heading", { name: "Order received" })).toBeVisible()
  await go(staff, "/admin/orders")
  for (const action of ["Confirm order", "Start preparing", "Mark as done"]) await click(staff, action)
  await expect(staff.getByRole("button", { name: "Mark as done" })).toHaveCount(0)
  await go(staff, "/admin/tables")
  await staff.locator("[data-service-table]").filter({ hasText: "6" }).first().press("Enter")
  await expect(staff.locator('[data-slot="sheet-content"]')).toContainText("Completed card")
  await click(staff, "Card")
  await staff.locator('[data-slot="dialog-content"]').getByRole("button").last().click()
  await expect(staff.locator('[data-slot="sheet-content"]')).toContainText("Session closed")
  assert.equal(
    (
      await pool.query(
        "SELECT FROM visit_settlements s JOIN issued_rewards r ON r.id=s.award WHERE r.origin='stamp' AND s.tender=3570 AND s.visit_id<>r.visit_id"
      )
    ).rowCount,
    1
  )
  await shot(staff, "cycle-paid")
}
