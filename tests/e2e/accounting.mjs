import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { expect as base } from "@playwright/test"

const expect = base.configure({timeout:25000})

// Synthetic schedules exercise Silver and a zero-net Gold close without a wallet.
export async function accounting({staff,customer,pool,shot,go,click,baseURL,step}) {
  await pool.query(`INSERT INTO reward_versions(id,definition,version,kind,value) VALUES ('fixture','test',1,'fixed',5000);
    INSERT INTO loyalty_policies(id,reward) VALUES ('fixture','fixture');
    INSERT INTO tier_versions(id,policy,rank,threshold,bps) VALUES
      ('regular','fixture',0,0,0),('silver-test','fixture',1,150000,500),('gold-test','fixture',2,169000,10000);
    UPDATE club_settings SET policy='fixture',revision=revision+1`)
  const sheet = staff.locator('[data-slot="sheet-content"]')
  const panel = staff.locator('[data-slot="dialog-content"]')
  const db = async (sql,id) => (await pool.query(sql,[id])).rows
  async function open(label,gross) {
    step(label)
    const id = randomUUID()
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
    await db("INSERT INTO visit_members(visit_id,member_id,source,linked_at,order_id) VALUES ($1,'fixture','automatic',1,$1)",id)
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
  await expect(customer.getByText("Silver",{exact:true}).first()).toBeVisible()
  await customer.getByText("Stamp card",{exact:true}).scrollIntoViewIfNeeded()
  await shot(customer,"m04-silver-stamps")
  const second=await open("Courtyard",20000)
  await staff.setViewportSize({width:390,height:844})
  await sheet.getByRole("checkbox").check()
  await expect(sheet).toContainText("19.000")
  await shot(staff,"m04-mobile-tier")
  await close(second,"Cash","paid",19000)
  await staff.setViewportSize({width:1280,height:900})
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
  await go(staff,"/admin/history")
  const reversed=staff.locator('[data-visit="'+second+'"]')
  await expect(reversed).toContainText("Reversed")
  await shot(staff,"m04-outcomes")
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
  console.log("PASS M04 tier, lost response, stamp, zero, unpaid, discount, reversal, Arabic dark History")
}
