import assert from "node:assert/strict"
import pg from "pg"
import { drizzle } from "drizzle-orm/node-postgres"
import { migrate } from "drizzle-orm/node-postgres/migrator"

// Synthetic raw close. One statement batch lets the deferred triggers see every write.
export function sale(id, gross, instant, { zone="Africa/Tunis", member="m", discount=0, award=null, tier=null }={}) {
  const at = Date.parse(instant)
  const net = gross-discount
  const ref = x => x ? "'"+x+"'" : "NULL"
  return `
  INSERT INTO restaurant_tables(id,label,qr_token_hash,created_at,updated_at) VALUES ('${id}','${id}','${id}',1,1);
  INSERT INTO table_visits(id,created_at,last_activity_at) VALUES ('${id}',${at}-1,${at}-1);
  INSERT INTO visit_tables(id,created_at,visit_id,table_id,generation,assigned_at,released_at)
    VALUES ('${id}',1,'${id}','${id}',1,1,${at});
  INSERT INTO visit_participants(id,created_at,visit_id,assignment_id,guest_number) VALUES ('${id}',1,'${id}','${id}',1);
  INSERT INTO dine_in_orders(id,visit_id,assignment_id,participant_id,origin,status,tracking_token_hash,idempotency_key_hash,request_hash,
    table_id,table_label_snapshot,subtotal_millimes,total_millimes,created_at,updated_at)
    VALUES ('${id}','${id}','${id}','${id}','guest','completed',repeat(md5('${id}'),2),repeat(md5('${id}'),2),repeat('d',64),'${id}','T',${gross},${gross},1,1);
  INSERT INTO dine_in_order_items(id,order_id,visit_id,line_number,product_name_snapshot,quantity,unit_price_millimes,line_subtotal_millimes,option_snapshots)
    VALUES ('${id}','${id}','${id}',1,'Test',1,${gross},${gross},'[]');
  INSERT INTO order_item_fulfillments(id,created_at,line_id,quantity,state,changed_at) VALUES ('${id}',1,'${id}',1,'served',1);
  INSERT INTO visit_members(visit_id,member_id,source,linked_at,order_id) VALUES ('${id}','${member}','automatic',1,'${id}');
  ${net ? `INSERT INTO payments(id,visit_id,bill_revision,item_count,method,created_at,device_id,command_id,amount_millimes)
    VALUES ('${id}','${id}',1,1,'cash',${at},'staff','${id}',${net});
  INSERT INTO payment_items(id,created_at,visit_id,payment_id,line_id,quantity,unit_millimes,total_millimes,snapshot)
    SELECT id,${at},id,id,id,1,${gross},${gross},to_jsonb(i) FROM dine_in_order_items i WHERE id='${id}';` : ""}
  INSERT INTO visit_settlements(visit_id,command_id,revision,bill_revision,member_id,payment_id,kind,created_at,zone,local_date,
    policy,tier,award,tender,unresolved,gross,eligible,discount,net)
    SELECT '${id}','${id}',1,1,'${member}',${ref(net && id)},'${net?"paid":"discounted"}',${at},'${zone}',
    (to_timestamp(${at}/1000.0) AT TIME ZONE '${zone}')::date,policy,${ref(tier)},${ref(award)},${net},0,${gross},${gross},${discount},${net} FROM club_settings;
  INSERT INTO settlement_lines(visit_id,line_id,quantity,unit,gross,eligible,discount,net) VALUES ('${id}','${id}',1,${gross},${gross},${gross},${discount},${net});
  UPDATE table_visits SET revision=2,bill_revision=2,state='closed',ordering_gate='locked',closed_at=${at} WHERE id='${id}';
  INSERT INTO command_receipts(id,created_at,actor_scope,operation,key_digest,request_digest,resource_id,result_revision,response_code)
    VALUES ('${id}',${at},'staff','staff.settle',repeat(md5('${id}'),2),repeat('a',64),'${id}',2,200);`
}

async function raceCredits(pool,q,row,member,sales) {
   const blocker = await pool.connect()
   await blocker.query("BEGIN")
   await blocker.query("SELECT id FROM members WHERE id=$1 FOR UPDATE",[member])
   const pending = Promise.allSettled(sales.map(q))
   try {
     const end=Date.now()+5000
     while ((await row("SELECT count(*)::int n FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock'")).n < 2)
       assert.ok(Date.now()<end,"both credits blocked on member")
   } finally {
     await blocker.query("COMMIT")
     blocker.release()
     for(const result of await pending) if(result.status==="rejected") throw result.reason
   }

}

async function checkDeficits(pool,q,row,reverse) {
  for (const [i,scenario] of ["outstanding","partial","again","concurrent","expired"].entries()) {
    const member = "debt"+i
    const id = key => member+key
    const date = day => "2027-02-"+String(day).padStart(2,"0")
    const pay = (key,day,award) => sale(id(key),award?16000:1000,date(day),{member,award,discount:award?15000:0})
    const undo = key => reverse(id(key),date(10))
    await q(`INSERT INTO members(id,created_at,email,email_key,full_name,phone,birthday,language,code,updated_at)
      VALUES ('${member}',1,'${member}@test','${member}@test','Fixture','123','2000-01-01','en','AAAAAAA${"CDEFG"[i]}',1);
      UPDATE club_settings SET policy='b',revision=revision+1`)
    await q(pay("one",1))
    await q(pay("two",2))
    const grant = await row("SELECT * FROM issued_rewards WHERE visit_id='"+id("two")+"'")
    // Redemption also earns a stamp on a separate cycle.
    await q(pay("use",3,grant.id))
    await q(pay("four",4))
    const second = await row("SELECT id FROM issued_rewards WHERE visit_id='"+id("four")+"'")
    await q("UPDATE club_settings SET policy='initial',revision=revision+1")
    await reverse(id("one"),date(5))
    const pending = () => row("SELECT * FROM open_card('"+member+"','initial')")
    assert.deepEqual(await pending(),{seq:1,terms:"b",credits:1,deficit:true})
    if (scenario==="partial") await reverse(id("two"),date(5))
    if (scenario==="concurrent") {
      const client = await pool.connect()
      let reversal
      try {
        await client.query("BEGIN")
        await client.query(pay("repay",6))
        reversal = Promise.allSettled([undo("use")])
        const end = Date.now()+5000
        while (!(await row(`SELECT EXISTS (SELECT FROM pg_stat_activity WHERE ${client.processID}=ANY(pg_blocking_pids(pid))) blocked`)).blocked)
          assert.ok(Date.now()<end,"reversal blocked by pending repayment")
        await client.query("COMMIT")
      } catch (error) {
        await client.query("ROLLBACK")
        throw error
      } finally {
        client.release()
        for (const result of await reversal ?? []) if (result.status==="rejected") throw result.reason
      }
    } else {
      if (scenario!=="outstanding") await q(pay("repay",6))
      if (scenario==="again") await undo("repay")
      assert.equal((await pending()).deficit,scenario!=="expired")
      await reverse(id("use"),scenario==="expired"?"2027-04-01":date(11))
    }
    const state = scenario==="concurrent"?"available":scenario==="expired"?"expired":"void"
    assert.equal((await row("SELECT live_award('"+grant.id+"') state")).state,state,scenario)
    assert.equal((await row("SELECT live_award('"+second.id+"') state")).state,"void")
    assert.deepEqual(await row("SELECT * FROM issued_rewards WHERE id='"+grant.id+"'"),grant)
    assert.equal((await row("SELECT count(*)::int n FROM issued_rewards WHERE member_id='"+member+"'")).n,2)
    assert.equal((await pending()).deficit,false)
    assert.deepEqual(await row(`SELECT v.state,a.released_at IS NOT NULL released,
      (SELECT sum(spend)::int FROM loyalty_entries WHERE visit_id=v.id) net
      FROM table_visits v JOIN visit_tables a ON a.visit_id=v.id WHERE v.id='${id("use")}'`),
      {state:"closed",released:true,net:0})
  }
  console.log("PASS partial, renewed, concurrent and expired deficits with independent cycles")
}

async function optionalStamps(pool, q, row, reverse) {
  await q(`INSERT INTO members(id,created_at,email,email_key,full_name,phone,birthday,language,code,updated_at)
    VALUES ('off',1,'off@test','off@test','Fixture','123','2000-01-01','en','ZZZZZZZZ',1)`)
  const pay = (id,n,at,options={}) => sale(id,n,at,{member:"off",...options})
  const totals = () => row(`SELECT sum(spend)::int spend,sum(stamps)::int stamps,count(card)::int cards,
    member_rank('off') rank FROM loyalty_entries WHERE member_id='off'`)
  assert.deepEqual(await row("SELECT goal,reward FROM loyalty_policies WHERE id='initial'"),{goal:null,reward:null})
  for (const column of ["goal","days"]) {
    assert.equal((await row(`SELECT column_default FROM information_schema.columns WHERE table_schema='public'
      AND table_name IN ('loyalty_policies','reward_versions') AND column_name='${column}'`)).column_default,null)
  }
  await q(pay("p1",1,"2027-01-01"))
  assert.deepEqual(await totals(),{spend:1,stamps:0,cards:0,rank:0})
  await q(pay("p2",149999,"2027-01-02"))
  assert.deepEqual(await totals(),{spend:150000,stamps:0,cards:0,rank:1})
  await q(pay("p3",1000,"2027-01-03",{tier:"silver",discount:50}))
  await q(pay("p4",349050,"2027-01-04"))
  assert.deepEqual(await totals(),{spend:500000,stamps:0,cards:0,rank:2})
  for (let i=5;i<=12;i++) await q(pay("p"+i,1,"2027-01-"+String(i).padStart(2,"0")))
  assert.deepEqual(await totals(),{spend:500008,stamps:0,cards:0,rank:2})
  assert.equal((await row(`SELECT count(*)::int n FROM visit_settlements s JOIN visit_tables a USING(visit_id)
    JOIN payments p ON p.id=s.payment_id WHERE s.member_id='off' AND s.tender=p.amount_millimes AND a.released_at=s.created_at`)).n,12)
  await raceCredits(pool,q,row,"off",["offA","offB"].map(id=>pay(id,1,"2027-01-13")))
  await reverse("p4","2027-01-14")
  assert.deepEqual(await totals(),{spend:150960,stamps:0,cards:0,rank:1})
  assert.equal((await row("SELECT count(*)::int n FROM issued_rewards WHERE origin='points'")).n,2)
  for (const name of ["issued_rewards WHERE origin<>'points'","reward_events","mail_jobs WHERE purpose='stamp'"])
    assert.equal((await row("SELECT count(*)::int n FROM "+name)).n,0)

  const version = async (goal,days) => {
    const id = "goal"+goal
    await q(`INSERT INTO reward_versions(id,definition,version,kind,value,days) VALUES ('${id}','card',${goal},'fixed',1000,${days});
      INSERT INTO loyalty_policies(id,reward,goal) VALUES ('${id}','${id}',${goal});
      INSERT INTO tier_versions(id,policy,rank,threshold,bps)
        SELECT id||'${id}','${id}',rank,threshold,bps FROM tier_versions WHERE policy='initial'`)
  }
  const publish = goal => q(`UPDATE club_settings SET policy='${goal?"goal"+goal:"initial"}',revision=revision+1`)
  for (const [goal,days] of [[3,1],[5,7],[8,14],[10,30],[12,45]]) await version(goal,days)
  for (const values of ["NULL,'goal3'","0,'goal3'","-1,'goal3'","3,'missing'"])
    await assert.rejects(q("INSERT INTO loyalty_policies(id,goal,reward) VALUES ('bad',"+values+")"),e=>["23514","23503"].includes(e.code))
  await assert.rejects(q("INSERT INTO reward_versions(id,definition,version,kind,value) VALUES ('bad','bad',1,'fixed',5)"),{code:"23502"})
  await assert.rejects(q("INSERT INTO reward_versions(id,definition,version,kind,value,days) VALUES ('bad','bad',1,'fixed',5,0)"),{code:"23514"})

  // Open under the initial schedule. Publish before the bill is paid.
  const old = pay("old",1,"2027-01-15").split("  INSERT INTO visit_tables")
  await q(old[0])
  await publish(3)
  await q("INSERT INTO visit_tables"+old[1].replace("FROM club_settings","FROM visit_policies WHERE visit_id='old'"))
  assert.deepEqual(await totals(),{spend:150961,stamps:0,cards:0,rank:1})
  let date=Date.parse("2027-01-15T23:00:00Z"), cycle=0
  const awards = async () => (await row("SELECT count(*)::int n FROM issued_rewards WHERE member_id='off' AND origin='stamp'")).n
  for (const [goal,days] of [[3,1],[8,14],[5,7],[10,30],[12,45]]) {
    if (goal!==3 && goal!==8) await publish(goal)
    for(let i=1;i<=goal;i++) {
      if(goal===3 && i===3) await publish(8)
      if(goal===12 && i===12) await publish(null)
      await q(pay("card"+goal+"x"+i,1,new Date(date).toISOString()))
      if(goal===3 && i===1) assert.deepEqual(await totals(),{spend:150962,stamps:1,cards:1,rank:1})
      assert.equal(await awards(),cycle+Number(i===goal))
      if(i===goal) {
        cycle++
        const grant=await row("SELECT id,reward,expires_at,visit_id FROM issued_rewards WHERE member_id='off' AND card="+cycle)
        assert.equal(grant.reward,"goal"+goal)
        assert.equal(grant.visit_id,"card"+goal+"x"+goal)
        assert.equal(Number(grant.expires_at),date+days*86400000)
        await assert.rejects(q(pay("early",2000,new Date(date).toISOString(),{award:grant.id,discount:1000})),/award unavailable/)
        await assert.rejects(q(pay("late",2000,new Date(Number(grant.expires_at)).toISOString(),{award:grant.id,discount:1000})),/award unavailable/)
      }
      date+=86400000
    }
  }
  const before = await totals()
  await q(pay("disabled",1,new Date(date).toISOString()))
  assert.deepEqual(await totals(),{...before,spend:before.spend+1})
  assert.equal(await awards(),5)
  assert.equal((await row("SELECT count(*)::int n FROM issued_rewards WHERE member_id='off' AND reward='goal3' AND generation=1")).n,1)
  await publish(5)
  const next = async id => {
    date+=86400000
    await q(pay(id,1,new Date(date).toISOString()))
    return (await row("SELECT stamps FROM loyalty_entries WHERE visit_id='"+id+"'")).stamps
  }
  await q("INSERT INTO reward_definitions VALUES ('card',true)")
  const blocker = await pool.connect()
  let settlement
  try {
    await blocker.query("BEGIN")
    await blocker.query("UPDATE reward_definitions SET enabled=false WHERE id='card'")
    settlement = Promise.allSettled([next("withdrawing")])
    const until = Date.now()+10000
    while (!(await row(`SELECT EXISTS (SELECT FROM pg_stat_activity WHERE ${blocker.processID}=ANY(pg_blocking_pids(pid))) blocked`)).blocked)
      assert.ok(Date.now()<until,"settlement waits for definition withdrawal")
    await blocker.query("COMMIT")
  } finally {
    await blocker.query("ROLLBACK")
    blocker.release()
    for(const result of await settlement ?? []) {
      if(result.status==="rejected") throw result.reason
      assert.equal(result.value,0)
    }
  }
  assert.equal(await next("withdrawn"),0)
  await q("UPDATE reward_definitions SET enabled=true WHERE id='card'")
  assert.equal(await next("promise1"),1)
  assert.equal(await next("promise2"),1)
  await q("UPDATE reward_definitions SET enabled=false WHERE id='card'")
  for(let i=3;i<=5;i++) assert.equal(await next("promise"+i),1)
  assert.equal(await awards(),6)
  const promised=await row("SELECT id FROM issued_rewards WHERE visit_id='promise5'")
  await q(pay("honor",1001,new Date(date+86400000).toISOString(),{award:promised.id,discount:1000}))
  assert.equal((await row("SELECT stamps FROM loyalty_entries WHERE visit_id='honor'")).stamps,0)
  date+=86400000
  assert.equal(await next("stillOff"),0)
  await q("UPDATE reward_definitions SET enabled=true WHERE id='card'")
  assert.equal(await next("return"),1)
  console.log("PASS optional stamps, 12 dates, concurrent spend, reversal, opening policy, frozen cycles and validity")
}

export async function checkLoyalty(config, prefix) {
  const pool = new pg.Pool(config)
  const q = sql => pool.query(sql)
  const row = async sql => (await q(sql)).rows[0]
  const balance = () => row("SELECT sum(spend)::int spend,sum(stamps)::int stamps,member_rank('m') rank FROM loyalty_entries WHERE member_id='m'")
  const reverse = (id,at="2027-03-01") => q(`INSERT INTO payment_reversals(id,payment_id,created_at,device_id,command_id,amount_millimes,reason)
    SELECT id,id,${Date.parse(at)},device_id,'reverse-'||id,amount_millimes,'fixture' FROM payments WHERE id='${id}'`)
  try {
    const db=drizzle({client:pool})
    if(prefix) {
      await migrate(db,{migrationsFolder:prefix,migrationsSchema:"public"})
      await q(`INSERT INTO members(id,created_at,email,email_key,full_name,phone,birthday,language,code,updated_at)
        VALUES ('m',1,'m@test','m@test','Fixture','123','2000-01-01','en','ABCDEFGH',1);
        INSERT INTO reward_versions(id,definition,version,kind,value,days) VALUES ('legacy','legacy',1,'fixed',500,7);
        INSERT INTO loyalty_policies(id,goal,reward) VALUES ('legacy',1,'legacy');
        INSERT INTO tier_versions(id,policy,rank,threshold,bps) SELECT 'pre'||id,'legacy',rank,threshold,bps FROM tier_versions WHERE policy='initial';
        UPDATE club_settings SET policy='legacy',revision=revision+1`)
      await q(sale("old",1000,"2027-01-01"))
      const grant=await row("SELECT * FROM issued_rewards")
      await migrate(db,{migrationsFolder:"./drizzle",migrationsSchema:"public"})
      const {origin,starts,source,zone,birthday_year,...preserved}=await row("SELECT * FROM issued_rewards")
      assert.deepEqual([origin,starts,source,zone,birthday_year],["stamp",null,null,null,null])
      assert.deepEqual(preserved,grant)
      await q(sale("later",501,"2027-01-02",{award:grant.id,discount:500}))
      assert.equal((await row("SELECT live_award('"+grant.id+"') state")).state,"spent")
      console.log("PASS populated M04 award preservation and subsequent redemption")
      return
    }
    await migrate(db, { migrationsFolder:"./drizzle", migrationsSchema:"public" })
    if (config.database==="publish_first" || config.database==="reverse_first")
      return await raceFirstPrize(pool, config.database==="publish_first")
    if (config.database==="birthday_test") return await checkBirthday(pool)
    if (config.database==="optional_test") {
      await starterBenefits(pool)
      await q("UPDATE club_settings SET policy='initial',revision=revision+1")
      return await optionalStamps(pool,q,row,reverse)
    }
    await q(`INSERT INTO members(id,created_at,email,email_key,full_name,phone,birthday,language,code,updated_at)
      VALUES ('m',1,'m@test','m@test','Fixture','123','2000-01-01','en','ABCDEFGH',1),
      ('n',1,'n@test','n@test','Other','123','2000-01-01','en','BCDEFGHJ',1);
      INSERT INTO reward_versions(id,definition,version,kind,value,days) VALUES ('test','test',1,'fixed',15000,30);
      INSERT INTO loyalty_policies(id,reward,goal,minimum) VALUES ('a','test',10,1),('b','test',2,1000);
      INSERT INTO tier_versions(id,policy,rank,threshold,bps)
        SELECT id||'a','a',rank,threshold,bps FROM tier_versions WHERE policy='initial';
      INSERT INTO tier_versions(id,policy,rank,threshold,bps)
        SELECT id||'b','b',rank,CASE WHEN rank=1 THEN 200000 ELSE threshold END,bps FROM tier_versions WHERE policy='initial';
      UPDATE club_settings SET policy='a',revision=revision+1;`)
    await q(sale("first",149999,"2027-01-01T22:59:59Z"))
    assert.deepEqual(await balance(),{spend:149999,stamps:1,rank:0})
    await q(sale("second",1,"2027-01-01T23:00:00Z"))
    assert.deepEqual(await balance(),{spend:150000,stamps:2,rank:1})
    await q("UPDATE club_settings SET policy='b',revision=revision+1")
    await q(sale("same",350000,"2027-01-02"))
    assert.deepEqual(await balance(),{spend:500000,stamps:2,rank:2})
    await reverse("same")
    assert.deepEqual(await balance(),{spend:150000,stamps:2,rank:1})
    await reverse("second")
    assert.deepEqual(await balance(),{spend:149999,stamps:1,rank:0})
    await assert.rejects(reverse("second"),{code:"23505"})
    for (let i=2;i<=9;i++) await q(sale("day"+i,1,"2027-01-0"+i))
    assert.equal((await balance()).stamps,9)
    for (const stage of ["issued_rewards","mail_jobs"]) {
      await q("CREATE TRIGGER failure BEFORE INSERT ON "+stage+" FOR EACH ROW EXECUTE FUNCTION preserve_history()")
      try {
        await assert.rejects(q(sale("ten",1,"2027-01-10")),/immutable history/)
        assert.equal((await balance()).stamps,9)
        assert.equal((await row("SELECT count(*)::int n FROM payments WHERE id='ten'")).n,0)
      } finally {await q("DROP TRIGGER failure ON "+stage)}
    }
    await q(sale("ten",1,"2027-01-10"))
    assert.equal((await row("SELECT expires_at FROM issued_rewards WHERE visit_id='ten'")).expires_at,String(Date.parse("2027-02-08T23:00Z")))
    assert.equal((await row("SELECT count(*)::int n FROM issued_rewards WHERE origin='stamp'")).n,1)
    await q(sale("eleven",1,"2027-01-11"))
    assert.equal((await balance()).stamps,10)
    await q(sale("twelve",1000,"2027-01-12"))
    await q(sale("thirteen",1000,"2027-01-13"))
    assert.equal((await row("SELECT count(*)::int n FROM issued_rewards WHERE origin='stamp'")).n,2)
    await reverse("day3")
    assert.equal((await row("SELECT action FROM reward_events")).action,"void")
    await q(sale("again",1,"2027-01-14"))
    assert.equal((await row("SELECT max(generation) n FROM issued_rewards")).n,2)
    await assert.rejects(q(sale("fake",1000,"2027-01-15",{tier:"silverb",discount:50})),/tier not earned/)
    await assert.rejects(q("UPDATE table_visits SET closed_at=closed_at+1 WHERE id='again'"))
    const spent = (await row("SELECT id FROM issued_rewards WHERE visit_id='thirteen'")).id
    await assert.rejects(q(sale("wrong",15001,"2027-01-15",{award:spent,discount:14999})),/award unavailable/)
    await q(sale("use",15001,"2027-01-15",{award:spent,discount:15000}))
    await reverse("twelve","2027-01-16")
    assert.equal((await row("SELECT action FROM reward_events WHERE visit_id='twelve'")).action,"deficit")
    await q(sale("offset",1000,"2027-01-17"))
    assert.equal((await row("SELECT count(*)::int n FROM issued_rewards WHERE origin='stamp'")).n,3)
    const original = await row("SELECT * FROM issued_rewards WHERE id='"+spent+"'")
    await reverse("use","2027-01-18")
    assert.equal((await row("SELECT live_award('"+spent+"') state")).state,"available")
    await assert.rejects(reverse("use","2027-01-18"),{code:"23505"})
    assert.deepEqual(await row("SELECT * FROM issued_rewards WHERE id='"+spent+"'"),original)
    assert.deepEqual(await row(`SELECT count(*)::int actions FROM reward_events WHERE award='${spent}' AND action='restore'`),{actions:1})
    assert.deepEqual(await row(`SELECT sum(spend)::int spend,sum(stamps)::int stamps FROM loyalty_entries WHERE visit_id='use'`),{spend:0,stamps:0})
    assert.equal((await row("SELECT count(*)::int n FROM issued_rewards WHERE origin='stamp'")).n,3)
    const gift = (await row("SELECT id FROM issued_rewards WHERE visit_id='again'")).id
    assert.equal((await row("SELECT live_award(id) state FROM issued_rewards WHERE visit_id='ten'")).state,"void")
    await q(sale("use2",15001,"2027-01-18",{award:gift,discount:15000}))
    await reverse("use2","2027-01-19")
    assert.equal((await row("SELECT live_award('"+gift+"') state")).state,"available")
    await q(sale("use3",15001,"2027-01-20",{award:gift,discount:15000}))
    await reverse("use3")
    assert.equal((await row("SELECT action FROM reward_events WHERE visit_id='use3' AND action<>'redeem'")).action,"expired")
    const other = {member:"n",zone:"America/New_York"}
    await q(sale("new",150000,"2027-01-20T04:59:59Z",other))
    assert.equal((await row("SELECT member_rank('n') rank")).rank,0)
    await raceCredits(pool,q,row,"n",["east","west"].map(id=>sale(id,25000,"2027-01-20T05:00:00Z",other)))
    assert.deepEqual(await row(`SELECT count(*)::int visits,sum(spend)::int spend,sum(stamps)::int stamps,member_rank('n') rank,
      (SELECT count(*)::int FROM issued_rewards WHERE member_id='n' AND origin='stamp') awards,
      (SELECT count(*)::int FROM tier_events WHERE member_id='n') upgrades FROM loyalty_entries WHERE member_id='n'`),
      {visits:3,spend:200000,stamps:2,rank:1,awards:1,upgrades:1})
    await q(sale("silver",1000,"2027-01-21",{...other,tier:"silverb",discount:50}))
    assert.equal((await row("SELECT spend::int FROM loyalty_entries WHERE visit_id='silver'")).spend,950)
    const bad = sale("bad",1000,"2027-01-22",other)
    for (const broken of [
      bad.replace(/INSERT INTO settlement_lines[^;]+;/,""),
      bad.replace("'bad','bad',1,1000,1000,1000,0,1000","'bad','bad',1,999,999,999,0,999"),
      bad.replace("'bad','bad',1,1000,1000,1000,0,1000","'bad','bad',1,1000,1000,1000,1001,-1"),
      bad.replace("NULL,NULL,1000,0,1000","NULL,NULL,999,0,1000"),
      bad.replace("1000,0,1000 FROM club_settings","1000,0,999 FROM club_settings"),
      bad.replace("id,id,id,1,1000","id,id,'first',1,1000"),
      bad.replace("id,id,id,1,1000","id,id,id,1,999"),
      bad.replace("1,'cash'","2,'cash'"),
    ]) {
      assert.notEqual(broken,bad)
      await assert.rejects(q(broken),e=>["23503","23514","23505"].includes(e.code))
      assert.equal((await row("SELECT count(*)::int n FROM table_visits WHERE id='bad'")).n,0)
    }
    await assert.rejects(q("INSERT INTO settlement_lines SELECT * FROM settlement_lines WHERE visit_id='silver'"))
    await assert.rejects(q("INSERT INTO visit_settlements SELECT * FROM visit_settlements WHERE visit_id='silver'"))
    await assert.rejects(q("UPDATE loyalty_entries SET spend=1"))
    await assert.rejects(q("INSERT INTO loyalty_entries SELECT * FROM loyalty_entries"))
    await checkDeficits(pool,q,row,reverse)
    console.log("PASS same member race, award restoration, expiry, deficit, malformed proof and immutable evidence")
    console.log("PASS stamp cycles, frozen minimum, Tunis midnight, permanent thresholds and reversals")
  } finally { await pool.end() }
}

async function checkBirthday(pool) {
  const q = async sql => (await pool.query(sql)).rows
  await q(`INSERT INTO members(id,created_at,email,email_key,full_name,phone,birthday,language,code,updated_at)
    VALUES ('winter',1,'w@test','w@test','Winter','123','2000-01-02','ar','ZBCDEFGH',1);
    INSERT INTO reward_versions(id,definition,version,kind,value,days) VALUES ('winter','winter',1,'fixed',2000,7);
    INSERT INTO birthday_policies(id,reward,prior,following) VALUES ('global','winter',3,5)`)
  const prepare = date => q("SELECT prepare_birthday('winter','"+date+"'::timestamptz,'Africa/Tunis')")
  await Promise.all([prepare("2026-12-26"),prepare("2026-12-26")])
  await q("UPDATE birthday_policies SET prior=NULL,following=NULL,first_day='2028-01-01',last_day='2028-01-04'")
  await Promise.all([prepare("2027-01-01"),prepare("2027-01-01")])
  await q("UPDATE birthday_policies SET reward=NULL,first_day=NULL,last_day=NULL")
  await prepare("2027-01-02")
  assert.deepEqual(await q("SELECT birthday_year, starts::text, expires_at::text FROM issued_rewards"),[{
    birthday_year:2027,starts:String(Date.parse("2026-12-29T23:00Z")),expires_at:String(Date.parse("2027-01-07T23:00Z"))
  }])
  assert.equal((await q("SELECT * FROM birthday_notices WHERE language='ar'")).length,3)
  await q("UPDATE birthday_policies SET reward='winter',prior=3,following=5")
  await q("INSERT INTO birthday_policies(id,member_id) VALUES ('winter','winter')")
  await prepare("2028-01-02")
  assert.equal((await q("SELECT * FROM issued_rewards")).length,1)
  await q("DELETE FROM birthday_policies WHERE id='winter'")
  await prepare("2027-01-02")
  await prepare("2028-01-10")
  assert.equal((await q("SELECT * FROM issued_rewards")).length,1)
  await q("UPDATE members SET birthday='2000-02-29' WHERE id='winter'")
  await prepare("2028-02-29")
  await prepare("2029-02-28")
  assert.equal((await q("SELECT * FROM issued_rewards")).length,3)
  await q("INSERT INTO reward_versions(id,definition,version,kind,value,days) VALUES ('cash','cash',1,'fixed',1000,1)")
  // A personal window and version override global terms only for future grants.
  await q(`INSERT INTO birthday_policies(id,member_id,reward,first_day,last_day)
    VALUES ('winter','winter','cash','2030-02-25','2030-03-02')`)
  await prepare("2030-02-21")
  await q("UPDATE birthday_policies SET reward=NULL,first_day=NULL,last_day=NULL WHERE id='winter'")
  await prepare("2030-02-27")
  await q("DELETE FROM birthday_policies WHERE id='winter'")
  await prepare("2030-02-28")
  await prepare("2030-03-01")
  await q("UPDATE members SET birthday='2000-03-12' WHERE id='winter'")
  await prepare("2030-03-05")
  await q("UPDATE members SET birthday='2000-02-29' WHERE id='winter'")
  assert.equal((await q("SELECT FROM birthday_notices n JOIN issued_rewards r ON r.id=n.award WHERE r.birthday_year=2030")).length,3)
  assert.deepEqual(await q("SELECT reward,starts::text,expires_at::text FROM issued_rewards WHERE birthday_year=2030"),
    [{reward:"cash", starts:String(Date.parse("2030-02-24T23:00Z")), expires_at:String(Date.parse("2030-03-02T23:00Z"))}])
  for (const [year,prior,following] of [[2031,3,0],[2032,0,5],[2033,0,0]]) {
    await q(`UPDATE birthday_policies SET prior=${prior},following=${following} WHERE id='global'`)
    const day=Date.UTC(year,1,year===2032 ? 29 : 28)-3600000
    await prepare(new Date(day).toISOString())
    assert.deepEqual(await q("SELECT starts::text,expires_at::text FROM issued_rewards WHERE birthday_year="+year),
      [{starts:String(day-prior*86400000),expires_at:String(day+(following+1)*86400000)}])
  }
  const manual="SELECT issue_gift('winter','cash','campaign','launch','2030-12-31T23:30Z','Africa/Tunis') id"
  const [first,again]=await Promise.all([q(manual),q(manual)])
  assert.equal(first[0].id,again[0].id)
  assert.equal((await q("SELECT expires_at::text AS end FROM issued_rewards WHERE source='launch'"))[0].end,
    String(Date.parse("2031-01-01T23:00Z")))
  await q("INSERT INTO reward_definitions VALUES ('cash',false)")
  await assert.rejects(q(manual.replace("launch","new")),{code:"23514"})
  await q("UPDATE reward_definitions SET enabled=true")
  const issue = "INSERT INTO issued_rewards(id,member_id,origin,source,created_at,starts,expires_at,zone,reward) VALUES ('gift','winter','manual','one',1,1,4102444800000,'Africa/Tunis','cash')"
  await q(issue)
  await assert.rejects(q(issue.replace("'gift'","'other'")),{code:"23505"})
  const hold = key=>q(`INSERT INTO reward_holds(award,member_id,token,draft,created_at,lease_end)
    VALUES ('gift','winter','${key}','{}',1,4102444800000)`)
  const competing=await Promise.allSettled([hold("left"),hold("right")])
  assert.equal(competing.filter(r=>r.status==="fulfilled").length,1)
  assert.equal(competing.find(r=>r.status==="rejected").reason.code,"23505")
  const pay=sale("present",1001,"2031-01-10",{member:"winter",award:"gift",discount:1000})
  await assert.rejects(q(pay),/award unavailable/)
  assert.equal((await q("SELECT * FROM payments")).length,0)
  await q("DELETE FROM reward_holds")
  await q(pay)
  assert.equal((await q("SELECT spend::int FROM loyalty_entries"))[0].spend,1)
  await q("INSERT INTO payment_reversals(id,payment_id,created_at,device_id,command_id,amount_millimes,reason) VALUES ('present','present',1936610000000,'staff','undo',1,'fixture')")
  assert.equal((await q("SELECT live_award('gift') AS state"))[0].state,"available")
  assert.equal((await q("SELECT sum(spend)::int total FROM loyalty_entries"))[0].total,0)
  await q(`UPDATE restaurant_catalogs SET payload='{"items":[{"id":"dish","name":{"en":"Original"}}]}' WHERE id=1;
    INSERT INTO reward_versions(id,definition,version,kind,target,days) VALUES ('meal','meal',1,'dish','dish',2);
    UPDATE restaurant_catalogs SET payload='{"items":[]}' WHERE id=1;
    UPDATE restaurant_catalogs SET payload='{"items":[{"id":"dish","name":{"en":"Replacement"}}]}' WHERE id=1`)
  assert.deepEqual(await q("SELECT name,retired FROM reward_targets"),[{name:{en:"Original"},retired:true}])
  await protectedSubmission(q)
  await rewardMatrix(q)
  console.log("PASS exclusive gift race, duplicate origin, one millime, reversal, target retirement")
  console.log("PASS birthday annual concurrency, override, leap dates and deduplicated intent")
}

async function rewardMatrix(q) {
  await q(`UPDATE restaurant_catalogs SET payload='{"items":[{"id":"p","name":{"en":"P"}}],"categories":[{"id":"c","name":{"en":"C"}}]}' WHERE id=1;
    INSERT INTO members(id,created_at,email,email_key,full_name,phone,birthday,language,code,updated_at)
      VALUES ('matrix',1,'matrix@test','matrix@test','Fixture','123','2000-01-02','en','QBCDEFGH',1)`)
  for(const [index,kind] of ["fixed","percent","choice","dish","category"].entries()) {
    const year=2032+index
    const discount=[900,150,1000,1000,1000][index]
    const dish=index>=2
    await q(`INSERT INTO reward_versions(id,definition,version,kind,value,target,days)
        VALUES ('${kind}','matrix',${index+1},'${kind}',${[900,1500,"null","null","null"][index]},${["null","null","null","'p'","'c'"][index]},7);
      INSERT INTO loyalty_policies(id,goal,reward) VALUES ('${kind}',1,'${kind}');
      INSERT INTO tier_versions(id,policy,rank,threshold,bps) SELECT id||'${kind}','${kind}',rank,threshold,bps FROM tier_versions WHERE policy='initial';
      UPDATE club_settings SET policy='${kind}',revision=revision+1;
      INSERT INTO birthday_policies(id,member_id,reward,prior,following) VALUES ('matrix','matrix','${kind}',0,0)
        ON CONFLICT (id) DO UPDATE SET reward=excluded.reward;
      SELECT prepare_birthday('matrix','${year}-01-02T02:00Z','Africa/Tunis');
      SELECT issue_gift('matrix','${kind}','manual','${kind}','${year}-01-02T02:00Z','Africa/Tunis');
      SELECT issue_gift('matrix','${kind}','campaign','${kind}','${year}-01-02T02:00Z','Africa/Tunis')`)
    await q(`insert into points_programs values(${index+1},true,250,1000);
      insert into points_steps select ${index+1},'matrix-${kind}',club_points('matrix')+1,'${kind}',true`)
    await q(sale("earn"+kind,1,year+"-01-02T03:00Z",{member:"matrix"}))
    const grants=await q("SELECT id,origin FROM issued_rewards WHERE member_id='matrix' AND reward='"+kind+"'")
    assert.deepEqual(grants.map(g=>g.origin).sort(),["birthday","campaign","manual","points","stamp"])
    for(const {id:award,origin} of grants) {
      const id=kind+origin
      let sql=sale(id,1000,year+"-01-02T04:00Z",{member:"matrix",award,discount})
      if(dish) sql=sql.replace("product_name_snapshot","product_id_snapshot,product_name_snapshot")
        .replace("1,'Test'","1,'p','Test'")
        .replace("INSERT INTO visit_settlements",`INSERT INTO reward_items VALUES ('${id}','c',1000);
        INSERT INTO visit_settlements`)
        .replace("line_id,quantity,unit,gross,eligible,discount,net) VALUES","line_id,quantity,unit,gross,eligible,discount,net,selected_unit) VALUES")
        .replace(",1000,1000,1000,1000,0);",",1000,1000,1000,1000,0,1);")
      await q(sql)
      assert.deepEqual(await q("SELECT tender::int,discount::int,live_award(award) state FROM visit_settlements WHERE visit_id='"+id+"'"),
        [{tender:1000-discount,discount,state:"spent"}])
    }
  }
  // One Gold member can choose among four conflicting offers without losing the others.
  await q(`INSERT INTO reward_versions(id,definition,version,kind,value,days) VALUES ('twenty','matrix',6,'fixed',20000,7);
    INSERT INTO loyalty_policies(id,goal,reward) VALUES ('gold-choice',1,'twenty');
    INSERT INTO tier_versions(id,policy,rank,threshold,bps) VALUES
      ('regular-choice','gold-choice',0,0,0),('silver-choice','gold-choice',1,100,500),('gold-choice','gold-choice',2,200,1000);
    UPDATE club_settings SET policy='gold-choice',revision=revision+1;
    UPDATE birthday_policies SET reward='dish' WHERE id='matrix';
    SELECT prepare_birthday('matrix','2037-01-02T02:00Z','Africa/Tunis');
    SELECT issue_gift('matrix','percent','manual','gold','2037-01-02T02:00Z','Africa/Tunis')`)
  await q(sale("qualify",1000,"2037-01-02T03:00Z",{member:"matrix"}))
  const instant="2037-01-02T04:00Z"
  assert.equal((await q("SELECT member_rank('matrix',"+Date.parse(instant)+") AS rank"))[0].rank,2)
  const active=()=>q("SELECT reward,live_award(id) state FROM issued_rewards WHERE member_id='matrix' AND expires_at>"+Date.parse(instant)+" ORDER BY reward")
  const offers=[{reward:"dish",state:"available"},{reward:"percent",state:"available"},{reward:"twenty",state:"available"}]
  assert.deepEqual(await active(),offers)
  const [{id:award}]=await q("SELECT id FROM issued_rewards WHERE member_id='matrix' AND source='gold'")
  const choice={member:"matrix",award,discount:3480}
  await assert.rejects(q(sale("combined",23200,instant,{...choice,tier:"gold-choice"})),{code:"23514"})
  assert.deepEqual(await active(),offers)
  await q(sale("oneChoice",23200,instant,choice))
  assert.deepEqual(await active(),[offers[0],{reward:"percent",state:"spent"},offers[2]])
  console.log("PASS Gold plus birthday dish, stamp voucher and manual percentage without stacking")
  console.log("PASS 25 PostgreSQL grants and redemptions across five types and five origins")
  await campaignMeals(q)
}

async function campaignMeals(q) {
  const at = "2037-01-03T12:00Z"
  for (const kind of ["percent", "dish", "category", "choice"]) {
    const id = "lunch-" + kind
    await q(`SELECT issue_gift('matrix','${kind}','campaign','${id}','2037-01-03T10:00Z','Africa/Tunis')`)
    const [{ award }] = await q(`SELECT id award FROM issued_rewards WHERE origin='campaign' AND source='${id}'`)
    const tea = kind !== "percent"
    const discount = tea ? 4200 : 3480
    let statement = sale(id, 23200, at, { member: "matrix", award, discount })
    // Split the standard single-line sale into a 19 TND main and one eligible tea.
    if (tea) statement = statement
      .replace("'Test',1,23200,23200", "'Main',1,19000,19000")
      .replace("INSERT INTO payments", `
        INSERT INTO dine_in_order_items(id,order_id,visit_id,line_number,product_id_snapshot,product_name_snapshot,quantity,unit_price_millimes,line_subtotal_millimes,option_snapshots)
          VALUES ('tea-${id}','${id}','${id}',2,'p','Mint tea',1,4200,4200,'[]');
        INSERT INTO order_item_fulfillments(id,created_at,line_id,quantity,state,changed_at)
          VALUES ('tea-${id}',1,'tea-${id}',1,'served',1);
        INSERT INTO reward_items VALUES ('tea-${id}','c',4200);
        INSERT INTO payments`)
      .replace("1,1,'cash'", "1,2,'cash'")
      .replace("id,id,id,1,23200,23200,to_jsonb(i) FROM dine_in_order_items i WHERE id=", "visit_id,visit_id,id,1,unit_price_millimes,line_subtotal_millimes,to_jsonb(i) FROM dine_in_order_items i WHERE visit_id=")
      .replace("0,23200,23200,4200,19000 FROM", "0,23200,4200,4200,19000 FROM")
      .replace("1,23200,23200,23200,4200,19000);", `1,19000,19000,0,0,19000);
        INSERT INTO settlement_lines(visit_id,line_id,quantity,unit,gross,eligible,discount,net,selected_unit)
          VALUES ('${id}','tea-${id}',1,4200,4200,4200,4200,0,1);`)
    await q(statement)
    assert.deepEqual(await q(`SELECT gross::int, eligible::int, discount::int, tender::int, live_award(award) state
      FROM visit_settlements WHERE visit_id='${id}'`),
      [{ gross: 23200, eligible: tea ? 4200 : 23200, discount, tender: tea ? 19000 : 19720, state: "spent" }])
  }
  console.log("PASS campaign 15 percent and three free tea settlements on 23200 millimes")
}

async function protectedSubmission(q) {
  for (const id of ["cancelled","rejected","removed","midnight"]) {
    const bind=`INSERT INTO reward_holds(award,member_id,token,draft,created_at,lease_end)
      VALUES ('gift','winter','${id}','{}',1,4102444800000);
      UPDATE reward_holds SET order_id='${id}',visit_id='${id}',lease_end=NULL WHERE award='gift';`
    const sql=sale(id,1001,"2100-01-02",id==="removed" ? {member:"winter"} : {member:"winter",award:"gift",discount:1000})
    const at=sql.indexOf("INSERT INTO payments")
    const ticket=sql.slice(0,at).replace("'completed'","'pending'")
    if(id==="removed") {
      await q(ticket+bind+"UPDATE dine_in_orders SET status='completed' WHERE id='removed';"+sql.slice(at))
      assert.deepEqual(await q("SELECT tender::int FROM visit_settlements WHERE visit_id='removed' AND award IS NULL"),[{tender:1001}])
      assert.equal((await q("SELECT FROM reward_selections WHERE token='removed' AND action='release'")).length,1)
      assert.equal((await q("SELECT FROM reward_events WHERE award='gift' AND visit_id='removed' AND action='redeem'")).length,0)
    } else if(id==="midnight") {
      await assert.rejects(q(ticket+bind.replace("4102444800000","2")), /invalid reward hold/)
      assert.equal((await q("SELECT * FROM reward_holds")).length,0)
      await assert.rejects(q(sql),/award unavailable/)
      await q(ticket+bind+"UPDATE dine_in_orders SET status='completed' WHERE id='midnight';"+sql.slice(at))
      assert.deepEqual(await q("SELECT tender::int FROM visit_settlements WHERE visit_id='midnight'"),[{tender:1}])
    } else {
      await q(ticket+bind)
      assert.deepEqual(await q("SELECT visit_id FROM reward_holds"),[{visit_id:id}])
      await q(`UPDATE dine_in_orders SET status='${id}' WHERE id='${id}';
        UPDATE order_item_fulfillments SET state='${id}' WHERE line_id='${id}'`)
      assert.equal((await q("SELECT live_award('gift') AS state"))[0].state,"available")
    }
    assert.equal((await q("SELECT * FROM reward_holds")).length,0)
    assert.equal((await q("SELECT * FROM reward_selections WHERE token='"+id+"'")).length,3)
  }
  console.log("PASS cancelled and rejected release, protected expiry and single-use evidence")
}

async function starterBenefits(pool) {
  const client = await pool.connect()
  const run = async (sql) => (await client.query(sql)).rows
  const grants = () => run("SELECT source, live_award(id) state,expires_at FROM issued_rewards WHERE origin='points' ORDER BY source")
  const pay = (id, n, date) => run(sale(id,n,date,{member:"starter"}))
  try {
    await run("BEGIN")
    await run(`INSERT INTO members(id,created_at,email,email_key,full_name,phone,birthday,language,code,updated_at)
      VALUES ('starter',1,'start@test','start@test','Starter','123','2000-01-01','en','ABCDEFFF',1)`)
    const points = async () => (await run("select club_points('starter')::int n"))[0].n
    assert.equal(await points(),250)
    await pay("near",49999,"2027-01-01")
    assert.equal(await points(),499)
    assert.deepEqual(await grants(),[])
    await pay("cross",1,"2027-01-02")
    assert.equal(await points(),500)
    assert.deepEqual(await grants(),[{source:"points:500",state:"available",expires_at:String(Date.parse("2027-01-31T23:00Z"))}])
    await pay("golden",100000,"2027-01-03")
    assert.equal(await points(),1000)
    const both=await grants()
    assert.equal(both.length,2)
    await run(`INSERT INTO payment_reversals(id,payment_id,created_at,device_id,command_id,amount_millimes,reason)
      SELECT id,id,1800000000000,device_id,'undo',amount_millimes,'fixture' FROM payments WHERE id='golden'`)
    assert.equal((await grants())[0].state,"void")
    await pay("againPoints",100000,"2027-01-16")
    assert.deepEqual(await grants(),both)
    for(let i=17;i<=23;i++) await pay("stamp"+i,1,"2027-01-"+i)
    assert.equal((await run("SELECT sum(stamps)::int total FROM loyalty_entries"))[0].total,10)
    assert.deepEqual(await run("SELECT id FROM issued_rewards WHERE origin='stamp'"),[])
    await run(`INSERT INTO reward_versions(id,definition,version,kind,value,days) VALUES ('later','later',1,'fixed',7000,7);
      INSERT INTO loyalty_policies(id,reward,goal) VALUES ('chosen','later',3);
      INSERT INTO tier_versions(id,policy,rank,threshold,bps)
        SELECT id||'chosen','chosen',rank,threshold,bps FROM tier_versions WHERE policy='initial';
      UPDATE club_settings SET policy='chosen',revision=revision+1;
      UPDATE club_settings SET revision=revision+1`)
    assert.deepEqual(await run("SELECT reward,card FROM issued_rewards WHERE origin='stamp'"),[{reward:"later",card:1}])
    assert.deepEqual(await grants(),both)
    await run("INSERT INTO points_programs VALUES (1,true,0,10)")
    const old=await points()
    await pay("rate",10000,"2027-01-24")
    assert.equal(await points(),old+100)
    await run("INSERT INTO points_programs VALUES(2,false,250,5)")
    await pay("disabled",10000,"2027-01-25")
    assert.equal(await points(),old+100)
    await run(`INSERT INTO points_programs VALUES(3,true,800,3);
      INSERT INTO payment_reversals(id,payment_id,created_at,device_id,command_id,amount_millimes,reason)
      SELECT id,id,created_at+1,device_id,'undo-rate',amount_millimes,'fixture' FROM payments WHERE id='rate'`)
    assert.equal(await points(),old)
    await pay("restarted",10000,"2027-01-26")
    assert.equal(await points(),old+30)
    await run(`INSERT INTO points_steps SELECT 3,milestone,threshold,reward,active FROM points_steps WHERE program=0;
      INSERT INTO members(id,created_at,email,email_key,full_name,phone,birthday,language,code,updated_at)
      VALUES ('newcomer',1,'new@test','new@test','New','123','2000-01-01','en','ABCDFFFF',1)`)
    assert.equal((await run("SELECT club_points('newcomer')::int n"))[0].n,800)
    assert.equal((await grants()).length,3)
    for (const [id,code,active,welcome,version] of [["zero","XYZABCDX",true,0,4],["paused","XYZABCDY",false,500,5]]){
      await run(`insert into points_programs values(${version},${active},${welcome},5);
        insert into members(id,created_at,email,email_key,full_name,phone,birthday,language,code,updated_at)
        values ('${id}',1,'${id}@test','${id}@test','Sample','123','2000-01-01','en','${code}',1)`)
    }
    await run("insert into points_programs values(6,true,900,5)")
    assert.deepEqual(await run("select club_points(id)::int n from members where id in ('zero','paused')"),[{n:0},{n:0}])
    const spend = (id,cost) => run(sale(id,cost,"2027-01-27",{member:"paused"}))
    const balance = async () => (await run("select club_points('paused')::int n"))[0].n
    await spend("fraction1",100)
    assert.equal(await balance(),0)
    await run("insert into points_programs values(7,true,0,10)")
    await spend("fraction2",50)
    assert.equal(await balance(),1)
    await run(`insert into points_steps select 7,milestone,threshold,reward,active from points_steps where program=0;
      insert into points_steps values(7,'extra',1500,'points:500',true)`)
    await spend("allThree",200000)
    assert.equal(await balance(),2001)
    await spend("pastThree",200000)
    assert.equal((await grants()).length,6)
  } finally {
    await client.query("ROLLBACK")
    client.release()
  }
}

// Each ordering starts with a fresh database and exactly one completed, unpriced card.
async function raceFirstPrize(pool, publishFirst) {
  await pool.query(`INSERT INTO members(id,created_at,email,email_key,full_name,phone,birthday,language,code,updated_at)
    VALUES ('m',1,'m@test','m@test','Fixture','123','2000-01-01','en','ABCDEFGH',1);
    INSERT INTO reward_versions(id,definition,version,kind,value,days) VALUES ('prize','prize',1,'fixed',7000,7);
    INSERT INTO loyalty_policies(id,reward,goal) VALUES ('chosen','prize',3);
    INSERT INTO tier_versions(id,policy,rank,threshold,bps)
      SELECT id||'chosen','chosen',rank,threshold,bps FROM tier_versions WHERE policy='initial'`)
  for (let day=1;day<=10;day++)
    await pool.query(sale("day"+day,1,"2027-01-"+String(day).padStart(2,"0")))
  const snapshot = async () => (await pool.query(`SELECT
    (SELECT sum(stamps)::int FROM loyalty_entries WHERE member_id='m' AND card=1) AS stamps,
    (SELECT array_agg(live_award(id) ORDER BY generation) FROM issued_rewards
      WHERE member_id='m' AND card=1) AS awards`)).rows[0]
  assert.deepEqual(await snapshot(), {stamps:10, awards:null})

  const publish = "UPDATE club_settings SET policy='chosen',revision=revision+1 WHERE id=1"
  const reverse = `INSERT INTO payment_reversals(id,payment_id,created_at,device_id,command_id,amount_millimes,reason)
    SELECT id,id,greatest(created_at+1,(extract(epoch from clock_timestamp())*1000)::bigint),
      device_id,'undo',amount_millimes,'fixture' FROM payments WHERE id='day10'`
  const first = await pool.connect()
  let waiting, committed = false
  try {
    await first.query("BEGIN")
    await first.query(publishFirst ? publish : reverse)
    const second = await pool.connect()
    // Observe rejection immediately even if the assertion fails before cleanup.
    waiting = second.query(publishFirst ? reverse : publish)
      .then(() => null, error => error).finally(() => second.release())
    const deadline = Date.now()+5000
    while (!(await first.query("SELECT pg_backend_pid()=ANY(pg_blocking_pids($1)) AS blocked",
      [second.processID])).rows[0].blocked) {
      assert.ok(Date.now()<deadline, "second transaction must wait for first-prize reconciliation")
    }
    await first.query("COMMIT")
    committed = true
    const failure = await waiting
    if (failure) throw failure
  } finally {
    try { if (!committed) await first.query("ROLLBACK") } finally { first.release() }
    await waiting
  }
  assert.deepEqual(await snapshot(), {stamps:9, awards:publishFirst ? ["void"] : null})
  await pool.query(sale("refill",1,"2027-01-12"))
  assert.deepEqual(await snapshot(), {stamps:10, awards:publishFirst ? ["void","available"] : ["available"]})
  console.log("PASS first stamp prize versus reversal", publishFirst ? "publication first" : "reversal first")
}

export async function checkPointsUpgrade(config,prefix,mode){
 const pool=new pg.Pool(config)
 try{
  const db=drizzle({client:pool})
  const q=sql=>pool.query(sql)
  const read=async sql=>(await q(sql)).rows
  await migrate(db,{migrationsFolder:prefix,migrationsSchema:"public"})
  await q(`INSERT INTO members(id,created_at,email,email_key,full_name,phone,birthday,language,code,updated_at)
    VALUES ('m',1,'m@test','m@test','Fixture','123','2000-01-01','en','ABCDEFGH',1);
    INSERT INTO loyalty_policies(id,goal,daily,minimum) VALUES ('custom',3,2,100);
    INSERT INTO tier_versions(id,policy,rank,threshold,bps)
    SELECT id||'custom','custom',rank,threshold,bps FROM tier_versions WHERE policy='initial';
    UPDATE club_settings SET policy='custom',revision=revision+1`)
  await q(sale("legacyPoints",150100,"2027-01-01"))
  if(mode==="paused") await q("update club_settings set policy='initial',revision=revision+1")
  const history=()=>read("select * from issued_rewards where origin='points' order by source")
  const terms=()=>read("select * from club_settings join loyalty_policies on policy=loyalty_policies.id")
  const before=await history(),published=await terms()
  assert.equal(before.length,2)
  for(let i=0;i<2;i++) await migrate(db,{migrationsFolder:"./drizzle",migrationsSchema:"public"})
  assert.deepEqual(await history(),before)
  assert.deepEqual(await terms(),published)
  assert.deepEqual(await read("select threshold from points_unlocks join points_steps using(program,milestone) order by 1"),[{threshold:500},{threshold:1000}])
  await q(sale("half",100,"2027-01-02"))
  assert.deepEqual(await read("select club_points('m')::int n"),[{n:1001}])
  assert.deepEqual(await history(),before)
  assert.deepEqual(await read("select sum(stamps)::int n from loyalty_entries"),[{n:2}])
  // Hold the same exclusive settings lock as publication until a second connection
  // reaches the shared earning fence. Its payment must use the committed version.
  const writer=await pool.connect(), cashier=await pool.connect()
  let waiting
  try{
   await writer.query("BEGIN")
   await writer.query("SELECT id FROM club_settings WHERE id=1 FOR UPDATE")
   waiting=cashier.query(sale("during",1000,"2027-01-03")).then(()=>null,err=>err)
   const deadline=Date.now()+5000
   while(!(await writer.query("select pg_backend_pid()=any(pg_blocking_pids($1)) as blocked",[cashier.processID])).rows[0].blocked){
    assert.ok(Date.now()<deadline,"payment waits for publication")
   }
   await writer.query(`insert into points_programs values(1,true,0,10);
     insert into points_steps values(1,'new-threshold',1011,'points:500',true);
     update club_settings set revision=revision+1 where id=1`)
   await writer.query("COMMIT")
   assert.equal(await waiting,null)
   assert.deepEqual(await read("select club_points('m')::int n"),[{n:1011}])
   assert.equal((await history()).length,3)
  }finally{
   await writer.query("ROLLBACK")
   await waiting
   writer.release()
   cashier.release()
  }
  console.log("PASS nine-increment upgrade",mode,"including immutable vouchers and fractional progress")
 } finally {await pool.end()}
}
