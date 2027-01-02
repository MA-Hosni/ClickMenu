import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { expect as base } from "@playwright/test"

const expect = base.configure({timeout:25000})

export async function publishStamps(pool,goal) {
  const id = "synthetic-"+goal
  await pool.query("INSERT INTO reward_versions(id,definition,version,kind,value,days) VALUES ($1,'voucher',$2,'fixed',5000,7)",[id,goal])
  await pool.query("INSERT INTO loyalty_policies(id,reward,goal) VALUES ($1,$1,$2)",[id,goal])
  await pool.query(`INSERT INTO tier_versions(id,policy,rank,threshold,bps)
    SELECT id||$1,$1,rank,threshold,bps FROM tier_versions WHERE policy='initial'`,[id])
  await pool.query("UPDATE club_settings SET policy=$1,revision=revision+1",[id])
}

export async function servedVisit(pool,label,gross,member,id=randomUUID()) {
  const db = async (sql,id) => pool.query(sql,[id])
  await pool.query("INSERT INTO restaurant_tables(id,label,qr_token_hash,created_at,updated_at) VALUES ($1,$2,repeat(md5($1),2),1,1)",[id,label])
  await pool.query("INSERT INTO table_visits(id,created_at,last_activity_at) VALUES ($1,$2,$2)",[id,Date.now()])
  await db("INSERT INTO visit_tables(id,created_at,visit_id,table_id,generation,assigned_at) VALUES ($1,1,$1,$1,1,1)",id)
  await db("INSERT INTO visit_participants(id,created_at,visit_id,assignment_id,guest_number) VALUES ($1,1,$1,$1,1)",id)
  await pool.query(`INSERT INTO dine_in_orders(id,visit_id,assignment_id,participant_id,origin,status,tracking_token_hash,idempotency_key_hash,request_hash,
    table_id,table_label_snapshot,subtotal_millimes,total_millimes,created_at,updated_at)
    VALUES ($1,$1,$1,$1,'guest','completed',repeat(md5($1),2),repeat(md5($1),2),repeat('d',64),$1,$2,$3,$3,$4,$4)`,[id,label,gross,Date.now()])
  await pool.query(`WITH item AS (INSERT INTO dine_in_order_items(id,order_id,visit_id,line_number,product_name_snapshot,quantity,unit_price_millimes,line_subtotal_millimes,option_snapshots)
    VALUES ($1,$1,$1,1,'Garden lunch',1,$2,$2,'[]') RETURNING id)
    INSERT INTO order_item_fulfillments(id,created_at,line_id,quantity,state,changed_at) SELECT id,1,id,1,'served',1 FROM item`,[id,gross])
  await pool.query("INSERT INTO visit_members(visit_id,member_id,source,linked_at,order_id) VALUES ($1,$2,'automatic',1,$1)",[id,member])
  return id
}

async function portalMatrix(page,pool,shot,go,baseURL) {
  const name = "Sam Olive ".repeat(10).trim()
  await pool.query("UPDATE members SET full_name=$1 WHERE id='fixture'",[name])
  const headings = {en:"Stamp card",fr:"Carte à tampons",ar:"بطاقة الأختام"}
  for (const [goal,locale,width,dark] of [
    [null,"en",1280,false],[null,"ar",320,true],[null,"fr",390,false],
    [3,"en",390,false],[5,"fr",1280,true],[8,"ar",320,true],
    [10,"en",320,false],[12,"fr",390,false],[100,"ar",320,true],
  ]) {
    if (goal) await publishStamps(pool,goal)
    await page.setViewportSize({width,height:844})
    await page.emulateMedia({colorScheme:dark?"dark":"light"})
    await page.context().addCookies([{name:"clickmenu-language",value:locale,url:baseURL}])
    await go(page,"/club")
    await page.locator("[data-account]").click()
    await page.getByRole("menuitem").first().click()
    await expect(page.locator("[data-club-profile] dd").first()).toHaveText(name)
    await page.locator("[data-section=overview]").click()
    await expect(page.locator("html")).toHaveAttribute("dir",locale==="ar"?"rtl":"ltr")
    await expect(page.locator("html")).toHaveClass(dark?/dark/:/light/)
    const heading=page.getByRole("heading",{name:headings[locale],exact:true})
    await expect(page.locator("main bdi").filter({hasText:/^150 TND$/})).toHaveCount(1)
    await expect(heading).toHaveCount(goal?1:0)
    if (goal) {
      const value=page.getByText("0 / "+goal,{exact:true})
      await expect(value).toHaveCSS("direction","ltr")
      await expect(page.locator("main [data-progress=stamps] progress")).toHaveCount(goal===100?1:0)
      await value.evaluate(el=>el.closest("section").scrollIntoView({block:"center",behavior:"instant"}))
    } else {
      await expect(page.locator("main [data-progress=stamps] progress,main section p bdi[aria-hidden]")).toHaveCount(0)
      await page.locator("main section").filter({has:page.locator("bdi",{hasText:/^150 TND$/})}).first().scrollIntoViewIfNeeded()
    }
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await shot(page,"policy-"+(goal??"off")+"-"+locale+"-"+width)
  }
  await page.context().addCookies([{name:"clickmenu-language",value:"en",url:baseURL}])
  await page.emulateMedia({colorScheme:"light"})
  await page.setViewportSize({width:390,height:844})
  await pool.query("UPDATE members SET full_name='Sam Olive' WHERE id='fixture'")
  console.log("PASS restored portal without stamps and configured goals 3, 5, 8, 10, 12, 100")
}

// Synthetic schedules exercise Silver and a zero-net Gold close without a wallet.
export async function accounting({staff,customer,pool,shot,go,click,baseURL,step}) {
  const tierOnly = process.argv.includes("--tier-only")
  async function card(material,label,locale,width,name) {
    await customer.context().addCookies([{name:"clickmenu-language",value:locale,url:baseURL}])
    await customer.setViewportSize({width,height:844})
    await customer.emulateMedia({colorScheme:locale==="ar"?"dark":"light"})
    await go(customer,"/club")
    const face = customer.locator('[data-material="'+material+'"]')
    await expect(face).toContainText((locale==="ar"?"النادي":"Club")+" · "+label)
    await expect(face.locator('strong[dir="ltr"]')).toHaveText("ABCDEFGH")
    if (name!=="fallback") await expect(customer.locator("main section dl dd").first()).toHaveText(label)
    if (tierOnly) await expect(customer.getByText(locale==="ar"?"بطاقة الأختام":locale==="fr"?"Carte à tampons":"Stamp card",{exact:true})).toHaveCount(0)
    await face.scrollIntoViewIfNeeded()
    await shot(customer,"card-"+name)
  }
  // Check the fresh installation before explicitly choosing the no-stamps policy.
  await customer.context().addCookies([{name:"clickmenu-language",value:"en",url:baseURL}])
  await go(customer,"/club")
  await expect(customer.getByRole("heading",{name:"Stamp card",exact:true})).toBeVisible()
  await expect(customer.getByText("0 / 10",{exact:true})).toBeVisible()
  await pool.query("UPDATE club_settings SET policy='initial',revision=revision+1 WHERE id=1")
  if (tierOnly) {
    await card("ivory","Member","en",390,"member")
    await customer.route("**/api/club/session",async route=>{
      const response=await route.fetch()
      const json=await response.json()
      delete json.member.progress
      await route.fulfill({response,json})
    },{times:1})
    await card("ivory","Member","en",390,"fallback")
    await expect(customer.getByText("Lifetime qualifying spend")).toHaveCount(0)
  } else await portalMatrix(customer,pool,shot,go,baseURL)
  if (tierOnly) await pool.query("INSERT INTO loyalty_policies(id) VALUES ('fixture')")
  else await pool.query(`INSERT INTO reward_versions(id,definition,version,kind,value,days) VALUES ('fixture','test',1,'fixed',5000,30);
    INSERT INTO loyalty_policies(id,reward,goal) VALUES ('fixture','fixture',10)`)
  await pool.query(`INSERT INTO tier_versions(id,policy,rank,threshold,bps) VALUES
      ('regular','fixture',0,0,0),('silver-test','fixture',1,150000,500),('gold-test','fixture',2,169000,10000);
    UPDATE club_settings SET policy='fixture',revision=revision+1`)
  const sheet = staff.locator('[data-slot="sheet-content"]')
  const panel = staff.locator('[data-slot="dialog-content"]')
  const db = async (sql,id) => (await pool.query(sql,[id])).rows
  async function open(label,gross) {
    step(label)
    const id = await servedVisit(pool,label,gross,"fixture")
    await go(staff,"/admin/tables")
    await staff.locator("[data-service-table]").filter({hasText:label}).press("Enter")
    await expect(sheet).toContainText("Garden lunch")
    return id
  }
  async function close(id,action,kind,tender,lose=false) {
    await click(staff,action)
    await expect(panel).toBeVisible()
    await shot(staff,"m04-"+action.replaceAll(" ","-"))
    if(lose) await staff.route("**/api/admin/settlement",async route=>{
      const result=await route.fetch()
      assert.ok(result.ok())
      await route.abort()
    },{times:1})
    await panel.getByRole("button").last().click()
    if(lose) {
      await expect(sheet).toContainText("Settlement unconfirmed")
      await shot(staff,"m04-recovery")
      await click(staff,"Retry confirmation")
    }
    await expect(sheet).toContainText("Session closed")
    assert.deepEqual(await db(`SELECT kind,tender::int,(SELECT count(*)::int FROM payments WHERE visit_id=$1) payments,
      (SELECT count(*)::int FROM loyalty_entries WHERE visit_id=$1) earnings FROM visit_settlements
      WHERE visit_id=$1 AND EXISTS(SELECT FROM visit_tables WHERE visit_id=$1 AND released_at IS NOT NULL)`,id),
      [{kind,tender,payments:+!!tender,earnings:+!!tender}])
  }
  const first=await open("Terrace",150000)
  await close(first,"Card","paid",150000,true)
  await go(customer,"/club")
  await expect(customer.locator('[data-material="silver"]')).toContainText("Club · Silver")
  await expect(customer.getByText("Silver",{exact:true}).first()).toBeVisible()
  if (tierOnly) await card("silver","Argent","fr",1280,"silver-fr")
  else {
    await customer.getByText("Stamp card",{exact:true}).scrollIntoViewIfNeeded()
    await expect(customer.getByText("1 / 10",{exact:true})).toBeVisible()
    await shot(customer,"m04-silver-stamps")
    await pool.query("UPDATE club_settings SET policy='initial',revision=revision+1")
    await go(customer,"/club")
    await expect(customer.getByText("1 / 10",{exact:true})).toBeVisible()
    await customer.getByText("1 / 10",{exact:true}).scrollIntoViewIfNeeded()
    await shot(customer,"frozen-after-disable")
    await pool.query("UPDATE club_settings SET policy='fixture',revision=revision+1")
  }
  const second=await open("Courtyard",20000)
  await staff.setViewportSize({width:390,height:844})
  await sheet.getByRole("checkbox").check()
  await expect(sheet).toContainText(/(?<![\d.])19 TND/)
  await shot(staff,"m04-mobile-tier")
  await close(second,"Cash","paid",19000)
  await staff.setViewportSize({width:1280,height:900})
  if (tierOnly) await card("obsidian","ذهبي","ar",320,"gold-ar")
  else await card("obsidian","Gold","en",390,"gold")
  const third=await open("Window",20000)
  await sheet.getByRole("checkbox").check()
  await close(third,"Close fully discounted bill","discounted",0)
  await close(await open("Patio",0),"Close zero balance","zero",0)
  const last=await open("Garden",15000)
  await sheet.locator("summary").filter({hasText:"Close unpaid"}).click()
  await sheet.getByRole("textbox").fill("Guest departed")
  await close(last,"Close unpaid","unpaid",0)
  await db(`INSERT INTO payment_reversals(id,created_at,amount_millimes,device_id,command_id,payment_id,reason)
    SELECT id,created_at+1,amount_millimes,device_id,gen_random_uuid(),id,'Fixture correction' FROM payments WHERE visit_id=$1`,second)
  await card("silver","Silver","en",390,"silver-reversed")
  await go(staff,"/admin/history")
  const reversed=staff.locator('[data-visit="'+second+'"]')
  await expect(reversed).toContainText("Reversed")
  await shot(staff,"m04-outcomes")
  const result=await staff.request.get(baseURL+"/api/admin/club/analytics?period=all",{headers:{"X-ClickMenu-Report":"1"}})
  assert.equal(result.status(),200)
  const {data:{money:m}}=await result.json()
  console.log("M08 accounting",m)
  assert.deepEqual([m.reversed,m.outstanding,m.zero,m.free,m.unpaid,m.reversedDiscount],[19000,15000,1,1,1,1000])
  await reversed.click()
  await expect(sheet).toContainText("Garden lunch")
  await shot(staff,"m04-reversal")
  await staff.context().addCookies([{name:"clickmenu-admin-language",value:"ar",url:baseURL}])
  await staff.emulateMedia({colorScheme:"dark"})
  await go(staff,"/admin/history")
  await expect(staff.locator("html")).toHaveAttribute("dir","rtl")
  await expect(staff.locator("html")).toHaveClass(/dark/)
  await reversed.click()
  await expect(sheet).toContainText("Garden lunch")
  await shot(staff,"m04-ar-dark")
  console.log("PASS M04 tier, lost response, zero, unpaid, discount, reversal, Arabic dark History")
}
