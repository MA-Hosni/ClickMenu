import { expect } from "@playwright/test"
import { createRequire } from "node:module"
import { randomBytes } from "node:crypto"
import assert from "node:assert/strict"
import { mkdir } from "node:fs/promises"
import { sale } from "../integration/loyalty.mjs"
import { profileHistory } from "./club-profile-history.mjs"
async function pick(p,name){
  await p.getByRole("button",{name:/^(Choose|Change) reward$/}).first().click()
  const dialog=p.getByRole("dialog")
  await expect(dialog.getByRole("button",{name:"Close",exact:true})).toBeVisible()
  await dialog.getByRole("textbox").fill(name)
  await dialog.getByRole("button",{name:new RegExp(name)}).click()
  await expect(dialog).toHaveCount(0)
  await expect(p.getByRole("button",{name:"Change reward",exact:true}).first()).toBeFocused()
}
async function confirmAction(p,name,action){
  await p.getByRole("button",{name,exact:true}).first().click()
  const dialog=p.getByRole("dialog")
  await dialog.getByRole("button",{name:action,exact:true}).click()
}
async function language(p,k){
 await p.locator('[data-edit="reward"]').getByRole("button",{name: {en:/English/,fr:/Français/,ar:/العربية/}[k]}).click()
}
export async function issueVoucher(browser, base, password, pool) {
  let p = await browser.newPage()
  await p.goto(base + "/admin/login")
  await p.locator("input[type=password]").fill(password)
  await p.getByRole("button", { name: "Sign in" }).click()
  await expect(p.locator("#admin-nav")).toBeVisible()
  const dir=process.env.REWARD_JOURNEY_DIR
  if(dir){
    const staff=await p.context().cookies()
    await p.context().close()
    const viewport={width:1440,height:960}
    const context=await browser.newContext({viewport,recordVideo:{dir,size:viewport}})
    await context.addCookies(staff)
    p=await context.newPage()
    p.setDefaultTimeout(30000)
  }
  await p.goto(base + "/admin/club")
  p.on("dialog", (d) => d.accept())
  await expect(p.locator("[name=brand]")).toBeVisible()
  const button = (name) => {
    console.log("Club voucher", name)
    return p.getByRole("button", { name, exact: true }).first().click()
  }
  const field = (k) => p.locator("[name=" + k + "]").first()
  await button("Rewards")
  await button("Create reward")
  await p.locator('[name=kind][value=fixed]').check()
  for (const [k, v] of [
    ["en", "House voucher"],
    ["fr", "Bon maison"],
    ["ar", "قسيمة المطعم"],
  ])
    {await language(p,k);await field("name" + k).fill(v)}
  await field("value").fill(process.argv.includes("--library") ? "5" : "30")
  await field("days").fill("10")
  if(dir)await p.waitForTimeout(2000)
  await p.locator("form[data-edit]").first().locator("button[type=submit]").click()
  await expect(p.getByText("Changes saved", { exact: true })).toBeVisible()
  if(process.argv.includes("--campaign-issued")){
    const {publishVoucher}=await import("./campaigns.mjs")
    await publishVoucher(p,base,pool)
    await p.context().close()
    return
  }
  await button("Customers")
  const profile = p.waitForResponse((r) =>
    r.url().endsWith("/api/admin/club") && r.request().postDataJSON().section === "summary"
  )
  await p.getByText("Sam Olive", { exact: true }).click()
  const loaded = await profile
  console.log("Club voucher profile", loaded.status())
  assert.equal(loaded.status(), 200)
  await expect(p.getByRole("heading", { name: "Sam Olive" })).toBeVisible()
  await button("Give reward")
  await pick(p,"House voucher")
  const buttonSubmit=p.getByRole("button",{name:"Review gift"})
  const attempts = []
  let lost = false
  await p.route("**/api/admin/club", async (route) => {
    if (route.request().postDataJSON().action === "gift")
      attempts.push([route.request().headers()["idempotency-key"], route.request().postData()])
    if (!lost && route.request().postDataJSON().action === "gift") {
      const response = await route.fetch()
      assert.equal(response.status(), 200)
      lost = true
      return route.abort()
    }
    await route.continue()
  })
  if(dir)await p.waitForTimeout(2000)
  await confirmAction(p,"Review gift","Add to wallet")
  await expect(p.getByText(/Unable to verify/)).toBeVisible()
  await expect(buttonSubmit).toBeDisabled()
  await expect(p.getByRole("button", { name: "Reload", exact: true })).toHaveCount(0)
  await button("Customers")
  await expect(buttonSubmit).toBeDisabled()
  await button("Retry original request")
  await expect(p.getByText("Changes saved", { exact: true })).toBeVisible()
  assert.equal(attempts.length, 2)
  assert.ok(attempts[0][0])
  assert.deepEqual(attempts[1], attempts[0])
  assert.equal(
    (
      await pool.query(
        "select from issued_rewards where source not in ('p','a','c') and origin='manual'"
      )
    ).rowCount,
    1
  )
  if(dir)await p.waitForTimeout(2000)
  const video=p.video()
  await p.context().close()
  if(video&&dir){await video.saveAs(dir+"/05a-issue.webm");await video.delete()}
  console.log("PASS issued a voucher through staff UI with lost acknowledgement")
}
async function checkPrivateAccess(request, base, member) {
  const session = await request.get(base + "/api/club/session")
  assert.equal(session.status(), 200)
  assert.match(session.headers()["cache-control"], /private.*no-store/)
  const profile = await session.json()
  if (member) assert.equal(profile.member.email, "club@example.org")
  else assert.deepEqual(profile, { member: null })

  const wallet = await request.post(base + "/api/club/wallet", {
    headers: { origin: base },
    data: { generation: profile.generation },
  })
  assert.equal(wallet.status(), member ? 200 : 401)
  assert.match(wallet.headers()["cache-control"], /private.*no-store/)
  if (member) assert.ok(Array.isArray((await wallet.json()).awards))
  else assert.equal(await wallet.json(), null)

  const account = await request.post(base + "/api/club/account", {
    headers: { origin: base },
    data: { generation: profile.generation },
  })
  assert.equal(account.status(), member ? 200 : 401)
  assert.match(account.headers()["cache-control"], /private.*no-store/)
  if (member) assert.equal((await account.json()).fullName, profile.member.fullName)
  else assert.equal(await account.json(), null)

  const worker = await request.get(base + "/api/maintenance/communications")
  assert.equal(worker.status(), 404)
  assert.match(worker.headers()["cache-control"], /private.*no-store/)
  assert.equal(await worker.text(), "")
}

export async function administration(browser, base, pool, password, cookie) {
  const dir = process.env.M06_REVIEW_DIR
  if (dir) await mkdir(dir, { recursive: true })
  for (const cookies of [[], [cookie]]) {
    const blocked = await browser.newContext()
    await blocked.addCookies(cookies)
    await checkPrivateAccess(blocked.request, base, cookies.length > 0)
    const response = await blocked.request.post(base + "/api/admin/club", {
      headers: { origin: base },
      data: { action: "read", section: "customers" },
    })
    assert.equal(response.status(), 401)
    assert.deepEqual(await response.json(), { error: "authentication_required" })
    assert.match(response.headers()["cache-control"], /no-store/)
    assert.ok(!(await response.text()).includes("Élise"))
    if(process.argv.includes("--campaigns")){
      const denied=await blocked.request.post(base+"/api/admin/club/campaigns",{headers:{origin:base},data:{action:"list"}})
      assert.equal(denied.status(),401)
      assert.deepEqual(await denied.json(), { error: "authentication_required" })
      assert.match(denied.headers()["cache-control"],/no-store/)
    }
    const report = await blocked.request.get(base+"/api/admin/club/analytics?period=all",{headers:{"X-ClickMenu-Report":"1"}})
    assert.equal(report.status(),401)
    assert.deepEqual(await report.json(), { error: "authentication_required" })
    assert.match(report.headers()["cache-control"],/no-store/)
    await blocked.close()
  }
  async function signIn() {
    const login = await browser.newPage()
    await login.goto(base + "/admin/login")
    await login.locator("input[type=password]").fill(password)
    await login.getByRole("button", { name: "Sign in" }).click()
    await login.waitForURL(url => url.pathname !== "/admin/login")
    await expect(login.locator("#admin-nav")).toBeVisible()
    await checkPrivateAccess(login.request, base, false)
    const cookies = await login.context().cookies()
    await login.context().close()
    return cookies
  }
  let staff = await signIn()
  if(process.argv.includes("--designer")){
    const {designer}=await import("./designer.mjs")
    return designer(browser,base,pool,staff,cookie)
  }
  if(process.argv.includes("--library")){
    const {reviewRewards}=await import("./reward-review.mjs")
    return reviewRewards(browser,base,pool,staff)
  }
  const {
    rows: [{ id }],
  } = await pool.query("select id from members where email='club@example.org'")
  const open = async (width = 1280) => {
    const viewport = { width, height: 900 }
    const c = await browser.newContext({
      viewport,
      recordVideo: dir ? { dir, size: viewport } : undefined,
    })
    await c.addCookies(staff)
    const p = await c.newPage()
    p.on("dialog", (d) => d.accept())
    await p.goto(base + "/admin/club")
    await expect(p.locator("[name=brand]")).toBeVisible()
    return p
  }
  let p = await open()
  const shot = async (label) => {
    console.log("Club", label)
    if (dir)
      await p.screenshot({ path: dir + "/" + label + ".png", fullPage: true, animations: "disabled" })
  }
  const close = async (name) => {
    const video = p.video()
    await p.context().close()
    if (video) {
      await video.saveAs(dir + "/" + name + ".webm")
      await video.delete()
    }
  }
  const btn = (name) => p.getByRole("button", { name, exact: true })
  const click = (name) => {console.log("Club action",name); return btn(name).first().click()}
  const input = (name) => p.locator("[name=" + name + "]").first()
  const fill = (k, v) => input(k).fill(v)
  const submit = async (form) => {
    const response = p.waitForResponse(
      (r) => r.url().endsWith("/api/admin/club") && r.request().postDataJSON().action !== "read"
    )
    const program=await form.getAttribute("data-edit")==="program"
    await form.locator("button[type=submit]").click()
    if(program)await p.getByRole("button",{name:"Publish changes"}).click()
    const r = await response
    console.log("command", r.request().postDataJSON().action, r.status())
    assert.ok(r.ok())
    if(r.request().postDataJSON().action==="reward"){
      await expect(form).toHaveCount(0)
      await expect(btn("Create reward").first()).toBeVisible()
    }else await expect(form).toBeVisible()
    await expect(p.getByText("Changes saved", { exact: true })).toBeVisible()
  }
  const editor = (n) => p.locator("form[data-edit]").nth(n)
  await shot("22-qr")
  const second = await open()
  await click("Overview")
  await expect(p.locator("[data-report]")).toBeVisible()
  await click("Settings")
  await expect(input("brand")).toBeVisible()
  await fill("brand", "Olive Club")
  await submit(editor(0))
  await expect(input("brand")).toHaveValue("Olive Club")
  await shot("21-brand")
  await second.locator("[name=brand]").fill("Old")
  await second.locator("form[data-edit] button[type=submit]").click()
  await expect(second.getByText(/Club changed/)).toBeVisible()
  if (dir) await second.screenshot({ path: dir + "/23-conflict.png" })
  const conflictVideo = second.video()
  await second.context().close()
  if (conflictVideo) {
    await conflictVideo.saveAs(dir + "/concurrent-edits.webm")
    await conflictVideo.delete()
  }
  const revalidated = p.waitForResponse(r => r.url().includes("/club/analytics?") && r.ok())
  await click("Overview")
  await revalidated
  await expect(p.getByText(/Registered members/)).toBeVisible()
  const bad = await p.request.get(base+"/api/admin/club/analytics?period=today&period=all",{headers:{"X-ClickMenu-Report":"1"}})
  assert.equal(bad.status(),400)
  await expect(p.locator("[data-report]")).toBeVisible()
  await shot("01-overview")
  await click("Customers")
  await expect(input("q")).toBeVisible()
  await shot("02-directory")
  await pool.query(`insert into members(id,created_at,email,email_key,full_name,phone,birthday,language,code,updated_at)
    select 'page'||i,1,'page+'||i||'@test','page+'||i||'@test','Amal '||i,'123456','2000-02-29','ar','ZZZZZZ'||translate(lpad(i::text,2,'0'),'01','AB'),1 from generate_series(1,24)i`)
  // A fixture insert has no application invalidation signal. Start a new document.
  await p.reload()
  await click("Customers")
  await click("Next")
  await expect(btn("Previous")).toBeEnabled()
  await shot("03-pagination")
  await click("Previous")
  await expect(p.getByText("Élise", { exact: true })).toBeVisible()
  const { customerDirectory } = await import("./customer-directory.mjs")
  await customerDirectory(p)
  await fill("q", "Élise")
  await click("Search")
  await p.getByText("More filters").click()
  await shot("03-search")
  await p.keyboard.press("Escape")
  await p.getByText("Élise", { exact: true }).click()
  await expect(p.getByText("Average bill")).toBeVisible()
  await shot("04-profile")
  await click("Visits")
  await expect(p.getByText("No results")).toBeVisible()
  await shot("24-empty")
  await click("Email history")
  await expect(p.getByText(/Welcome/)).toBeVisible()
  await shot("06-mail")
  await click("Birthday")
  await click("Correct birthday")
  await fill("birthday", "2000-02-29")
  await fill("reason", "Verified date")
  await shot("07-correction")
  await confirmAction(p,"Review correction","Correct birthday")
  await expect(p.getByText("Changes saved",{exact:true})).toBeVisible()
  await expect(p.getByText("Recent corrections")).toBeVisible()
  await shot("19-correction-audit")
  await close("customer")
  p = await open()
  await click("Rewards")
  for (const k of ["dish", "category", "choice", "percent", "fixed"]) {
    await click("Create reward")
    await p.locator('[name=kind][value='+k+']').check()
    for (const [l, v] of [
      ["en", "Olive"],
      ["ar", "زيتون"],
      ["fr", "Olive"],
    ])
      {await language(p,l);await fill("name" + l, v + " " + k)}
    if (k === "dish" || k === "category") await input("target").check()
    if (k === "percent" || k === "fixed") await fill("value", "15")
    await fill("days", "14")
    await shot("14-" + k)
    await submit(editor(0))
    await expect(input("kind")).toHaveCount(0)
  }
  await shot("13-rewards")
  if(process.argv.includes("--campaigns")){
    const {campaignJourney}=await import("./campaigns.mjs")
    await campaignJourney({p,base,pool,id,shot,open})
    await close("campaign-publication")
    if(process.argv.includes("--analytics")) await (await import("./analytics.mjs")).explore({browser,staff,pool,base,id})
    return
  }
  await click("Set up birthday rewards")
  await pick(p,"Olive category")
  await p.getByText("Around the birthday",{exact:true}).click()
  await fill("following","3")
  await p.locator('a[href="#admin-content"]').first().press("Enter")
  await expect(p.getByRole("dialog")).toHaveCount(0)
  await click("Customers")
  await expect(p.getByRole("dialog")).toBeVisible()
  await p.getByRole("dialog").getByRole("button",{name:"Cancel"}).click()
  await expect(p.locator('[name=following]')).toHaveValue("3")
  await shot("15-birthday")
  await confirmAction(p,"Review changes","Publish changes")
  await expect(p.getByText("Changes saved",{exact:true})).toBeVisible()
  await click("Edit program")
  await fill("following", "7")
  const dialogs = []
  p.removeAllListeners("dialog")
  p.on("dialog", (d) => {
    dialogs.push(d.message())
    return d.message() === "Discard unsaved changes?" ? d.accept() : d.dismiss()
  })
  await click("Create reward")
  await expect(input("following")).toHaveValue("7")
  assert.equal(dialogs.length, 0)
  await click("Cancel")
  await p.locator("[data-actions]").first().click()
  await click("Archive reward")
  assert.deepEqual(dialogs, [])
  await expect(p.getByRole("dialog")).toContainText("Discard unsaved changes?")
  await p.getByRole("dialog").getByRole("button",{name:"Discard changes"}).click()
  const archive=p.getByRole("dialog")
  await expect(archive).toContainText("Started cards")
  await archive.getByRole("button",{name:"Cancel"}).click()
  await expect(archive).toHaveCount(0)
  await expect(input("following")).toHaveValue("7")
  dialogs.length = 0
  await click("Loyalty")
  assert.deepEqual(dialogs, [])
  await expect(p.getByRole("dialog")).toContainText("Discard unsaved changes?")
  await p.getByRole("dialog").getByRole("button",{name:"Discard changes"}).click()
  await close("rewards-and-birthday")
  for (const fallback of [false, true]) {
    const journey = await browser.newPage()
    try {
      await journey.context().addCookies(staff)
      await profileHistory(journey, base, "Amal 10", fallback)
    } finally {
      await journey.context().close()
    }
  }
  p = await open()
  await click("Loyalty")
  await click("Choose reward")
  await p.getByRole("dialog").getByRole("button",{name:/Olive dish/}).click()
  const previewGoal = async goal => {
    await p.goto(base + "/club")
    await expect(p.locator("[data-stamps] span")).toHaveCount(goal)
    await expect(p.locator("h2").first()).toContainText("Shakshuka")
    await p.locator("[data-stamps]").evaluate(el=>el.scrollIntoView({block:"center"}))
    if (dir) await p.waitForTimeout(2500)
    await shot("public-"+goal)
    await p.goto(base + "/admin/club")
    await click("Loyalty")
  }
  await fill("goal", "3")
  await shot("08-stamps")
  if(dir) await p.waitForTimeout(1600)
  await submit(editor(0))
  await previewGoal(3)
  await expect(input("goal")).toHaveValue("3")
  await pool.query(
    sale("m06a", 5000, "2026-01-01T12:00:00Z", { member: id }) +
      sale("m06b", 6000, "2026-01-02T12:00:00Z", { member: id })
  )
  await fill("goal", "8")
  await shot("09-goal")
  if(dir) await p.waitForTimeout(1600)
  await submit(editor(0))
  await previewGoal(8)
  await expect(input("goal")).toHaveValue("8")
  await click("Membership levels")
  const { reviewOwnership } = await import("./level-review.mjs")
  await reviewOwnership(p)
  await p.getByRole("button",{name:"Edit",exact:true}).nth(1).click()
  await p.getByLabel("Lifetime spending · TND").fill("200")
  await shot("11-tiers")
  await click("Custom color")
  await p.getByLabel("HEX",{exact:true}).fill("#d3dcec")
  await shot("12-card")
  await click("Review changes")
  await click("Publish changes")
  await expect(btn("Add level")).toBeVisible()
  await expect(p.getByText("Changes saved",{exact:true})).toBeVisible()
  const addLevel=btn("Add level")
  await addLevel.focus()
  await p.keyboard.press("Enter")
  await p.getByLabel("Level name",{exact:true}).fill("Bronze")
  await click("Fill empty translations with this text")
  const threshold=p.getByLabel("Lifetime spending · TND")
  await threshold.fill("200")
  await expect(btn("Review changes")).toBeDisabled()
  await threshold.fill("75")
  await p.getByLabel("Permanent discount · %").fill("2.5")
  await click("Emerald")
  await click("Try your program")
  const simulator=p.getByRole("dialog")
  await expect(simulator).toContainText("Bronze · 2.5%")
  await expect(simulator).toContainText("1.250 TND")
  await p.keyboard.press("Escape")
  await click("Cancel")
  await expect(addLevel).toBeFocused()
  await close("stamps-and-tiers")
  p = await open()
  await click("Customers")
  await p.getByText("Élise", { exact: true }).click()
  await expect(p.getByText("2 / 3")).toBeVisible()
  await shot("10-frozen")
  await click("Visits")
  await expect(p.getByText(/Test/).first()).toBeVisible()
  await shot("05-purchases")
  await click("Birthday")
  const preview=p.locator("[data-range]")
  const inherited = await preview.innerText()
  await p.getByText("Personalize reward").click()
  await pick(p,"Olive fixed")
  await p.getByText("Around the birthday",{exact:true}).click()
  await fill("following", "15")
  await expect(preview).not.toHaveText(inherited)
  await p.getByText("Use global settings",{exact:true}).click()
  await expect(preview).toHaveText(inherited)
  await p.getByText("Personalize reward").click()
  await shot("16-override")
  await p.locator('a[href="#admin-content"]').press("Enter")
  await expect(p.locator("#admin-content")).toBeFocused()
  await expect(input("following")).toHaveValue("15")
  await confirmAction(p,"Review changes","Publish changes")
  await expect(p.getByText("Changes saved",{exact:true})).toBeVisible()
  await click("Give reward")
  await pick(p,"Olive fixed")
  await shot("17-gift")
  await p.route("**/api/admin/club", async (route) => {
    if (route.request().postDataJSON().action !== "gift") return route.continue()
    const response = await route.fetch()
    assert.equal(response.status(), 200)
    await pool.query("delete from sessions")
    await route.abort()
  }, { times: 1 })
  await confirmAction(p,"Review gift","Add to wallet")
  await click("Retry original request")
  await expect(btn("Reload")).toBeVisible()
  await close("gift-session-loss")
  staff = await signIn()
  p = await open()
  await click("Customers")
  await p.getByText("Élise", { exact: true }).click()
  await click("Give reward")
  await expect(p.getByText("Last gift issued", { exact: true })).toBeVisible()
  await expect(p.getByText(/Olive fixed/).first()).toBeVisible()
  await expect(editor(0)).toHaveCount(0)
  await click("Start a separate gift")
  await expect(btn("Choose reward")).toBeVisible()
  await expect(btn("Review gift")).toHaveCount(0)
  assert.equal((await pool.query(
    "select id from issued_rewards where member_id=$1 and origin='manual'", [id]
  )).rowCount, 1)
  await click("Reward history")
  await expect(p.getByText(/Manual gift/)).toBeVisible()
  await shot("20-history")
  await p.context().clearCookies()
  await p.context().addCookies([cookie])
  await p.goto(base + "/club")
  await expect(p.getByText("Olive Club", { exact: true })).toBeVisible()
  await p.locator("[data-section=rewards]").click()
  await expect(p.locator("[data-wallet]")).toContainText("15")
  await shot("18-wallet")
  await close("personal-gift")
  p = await open()
  await p.locator('#admin-nav a[href$="/restaurant"]').click()
  await p.locator("#profile-name").fill("Draft restaurant")
  await p.locator('#admin-nav a[href$="/club"]').click()
  for (const tab of ["Overview", "Customers", "Loyalty", "Rewards", "Campaigns", "Settings"])
    await click(tab)
  await p.locator('#admin-nav a[href$="/restaurant"]').click()
  await expect(p.locator("#profile-name")).toHaveValue("Draft restaurant")
  await p.locator('#admin-nav a[href$="/club"]').click()
  await click("Rewards")
  await click("Create reward")
  for (const k of ["en", "fr", "ar"]) {await language(p,k);await fill("name" + k, "Catalog")}
  await p.locator('[name=kind][value=dish]').check()
  await input("target").check()
  await fill("days", "3")
  const changed = await p.request.post(base + "/api/admin/operations", {
    headers: { origin: base, "idempotency-key": randomBytes(32).toString("base64url") },
    data: { product: await input("target").inputValue(), available: false, expectedRevision: "1" },
  })
  assert.equal(changed.status(), 200)
  await editor(0).locator("button[type=submit]").click()
  await expect(p.getByRole("status").filter({ hasText: /Club changed/ })).toBeVisible()
  await shot("30-catalog")
  await close("catalog-conflict")
  await pool.query(`select issue_gift(m.id,v.id,'manual','retired-fixture',clock_timestamp(),'Africa/Tunis')
   from members m cross join reward_versions v where m.email='club@example.org' and v.kind='dish';
   update restaurant_catalogs set payload=jsonb_set(jsonb_set(payload::jsonb,'{items}',(payload::jsonb->'items')-0),'{revision}',to_jsonb(revision+1))::text,
   revision=revision+1,price_reviewed_revision=null,price_reviewed_at=null where id=1`)
  p = await open()
  await click("Customers")
  await p.getByText("Élise", { exact: true }).click()
  await click("Reward history")
  await p.getByText("Replace reward", { exact: true }).first().click()
  await editor(0).locator("select").selectOption({ label: "Olive fixed · Voucher (TND) 15 TND" })
  await fill("reason", "Dish removed from the menu")
  await shot("19-retired-target")
  await editor(0).locator("button[type=submit]").click()
  await expect(p.getByText("Replacement issued")).toBeVisible()
  await shot("19-replacement")
  const { reservedLastReward } = await import("./customer-reads.mjs")
  await reservedLastReward(p, pool)
  await close("audited-replacement")
  // The mobile journey and the tier/size probes share the directory's IP
  // budget. A 429 precedes size validation. Start this group with room for
  // the UI reads, seven preview/write/read triples and both 413 assertions.
  const { LIMITS } = createRequire(import.meta.url)("../../lib/rate-limit.ts")
  const { limit, windowMs } = LIMITS.clubAdmin
  const { rows: [budget] } = await pool.query(
    "select count,window_start from rate_limits where key like 'clubAdmin:%' order by window_start desc,count desc limit 1"
  )
  const remaining = Number(budget.window_start) + windowMs - Date.now()
  if (budget.count + 40 > limit && remaining > 0) {
    console.log("Club administration respecting minute window", budget.count, remaining)
    await new Promise(resolve => setTimeout(resolve, remaining))
  }
  p = await open(390)
  for (const [lang, tab] of [
    ["ar", "العملاء"],
    ["fr", "Clients"],
  ]) {
    await p.locator("header select").selectOption(lang)
    await click(tab)
    await expect(input("q")).toBeVisible()
    for (const width of [320, 375, 390, 430, 768, 1024, 1280, 1440]) {
      await p.setViewportSize({ width, height: 800 })
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width)
      if (width === 320 || width === 390) await shot("25-" + lang + width)
    }
    await p.setViewportSize({ width: 390, height: 800 })
    await p.getByText("Élise", { exact: true }).click()
    await expect(p.locator("main h2").first()).toBeVisible()
    await shot(lang === "ar" ? "26-arabic" : "27-french")
  }
  await p.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" })
  await expect(p.locator("html")).toHaveClass(/dark/)
  await shot("28-dark")
  await p.setViewportSize({ width: 640, height: 320 })
  await click("Fidélité")
  await expect(input("goal")).toHaveValue("8")
  await shot("29-constrained")
  await p.locator("header select").selectOption("ar")
  await p.setViewportSize({ width: 320, height: 720 })
  await editor(0).getByRole("switch").first().click()
  await editor(0).locator("button[type=submit]").click()
  await p.getByRole("button",{name:"نشر التغييرات"}).click()
  await expect(p.getByText("تم الحفظ", { exact: true })).toBeVisible()
  await shot("26-arabic-stamps")
  const post = (data) => p.request.post(base + "/api/admin/club", {
    headers: { origin: base, "idempotency-key": randomBytes(32).toString("base64url") },
    data,
  })
  const { config, tiers } = await (await post({ action: "read", section: "loyalty" })).json()
  const { rows: [catalog] } = await pool.query("select revision from restaurant_catalogs")
  const labels = (n) => ({ en: "a".repeat(n), fr: "é".repeat(n), ar: "ت".repeat(n) })
  const schedule = tiers.map((t) => ({
    level:t.level,archived:false,rank: t.rank, rate: String(t.bps / 100), threshold: String(Number(t.threshold) / 1000),
    material: "ivory", color: "", names: labels(64), benefits: labels(240),
  }))
  let revision = config.revision
  while (schedule.length < 7) {
    const rank = schedule.length
    schedule.push({ ...schedule[0],level:null, rank, threshold: String(rank * 1000), rate: "20" })
    const preview=await (await post({action:"read",section:"loyalty",levelPreview:schedule.map(({level,archived,rate,threshold})=>({level,archived,rate,threshold}))})).json()
    const data = { action: "tiers", impact:preview.levelReview.token, revision, confirm: true, catalog: catalog.revision, tiers: schedule }
    const response = await post(data)
    console.log("Tier bytes", Buffer.byteLength(JSON.stringify(data)), response.status())
    assert.equal(response.status(), 200)
    revision = (await response.json()).revision
    const readback = await post({ action: "read", section: "loyalty" })
    assert.equal(readback.status(), 200)
    const current = await readback.json()
    schedule[rank].level=current.tiers[rank].level
  }
  assert.equal((await post({ action: "tiers", padding: "x".repeat(131072) })).status(), 413)
  assert.equal((await post({ action: "read", padding: "x".repeat(8192) })).status(), 413)
  await pool.query("delete from sessions")
  await click("العملاء")
  await expect(p.getByRole("button", { name: "إعادة التحميل" })).toBeVisible()
  await expect(p.getByText("Élise")).toHaveCount(0)
  await close("mobile")
  console.log("PASS Club administration")
}
