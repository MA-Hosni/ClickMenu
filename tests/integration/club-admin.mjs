import assert from "node:assert/strict"
import { createRequire } from "node:module"
import { randomBytes } from "node:crypto"
import { sale } from "./loyalty.mjs"
const load = createRequire(import.meta.url)
export async function checkAdministration(query, cookie) {
  const { readClub, customers } = load("../../features/admin/club/read.ts")
  const { change } = load("../../features/admin/club/write.ts")
  const read = (section, params = {}) => readClub(cookie, { section, ...params })
  await assert.rejects(readClub(null, { section: "customers" }), { status: 401 })
  await query(`insert into members(id,created_at,email,email_key,full_name,phone,birthday,language,code,updated_at)
 select 'crm'||i,1,'crm+'||i||'@example.test','crm+'||i||'@example.test','ليلى','123','2000-02-29','ar','ZZZ'||translate(lpad(i::text,5,'0'),'01','AB'),1 from generate_series(1,10000)i`)
  for (let i = 0; i < 10; i++) {
    await query(
      Array.from({ length: 10 }, (_, j) =>
        sale("history" + i + "-" + j, 23000, "2026-01-01T12:00:00Z", {
          member: "crm" + (100 + i * 10 + j),
        })
      ).join("\n")
    )
  }
  await query("analyze members; analyze visit_settlements; analyze loyalty_entries")
  const { sql } = load("drizzle-orm")
  const { withDatabaseTransaction } = load("../../db/transaction.ts")
  await withDatabaseTransaction(async (tx) => {
    await customers(
      {
        async execute(statement) {
          const { rows } = await tx.execute(sql`explain (analyze,buffers,format json) ${statement}`)
          const report = rows[0]["QUERY PLAN"][0]
          const scans = new Set()
          function collect(plan) {
            scans.add(plan["Node Type"])
            for (const sub of plan.Plans ?? []) collect(sub)
          }
          collect(report.Plan)
          console.log(
            "CRM plan",
            report["Execution Time"],
            report.Plan["Shared Hit Blocks"],
            [...scans].join(",")
          )
          return { rows: [] }
        },
      },
      { q: "ليلى", sort: "spend" },
      null,
      "Africa/Tunis"
    )
  })
  const { analytics } = load("../../features/admin/operations/analytics.ts")
  const report = (params) => withDatabaseTransaction(tx => analytics(tx, new URLSearchParams(params)))
  const golden = await report("period=custom&from=2026-01-01&to=2026-01-01")
  assert.equal(golden.money.linked,2300000)
  assert.equal(golden.money.paid,100)
  assert.equal(golden.money.average,23000)
  assert.equal(golden.money.qualifying,2300000)
  assert.equal(golden.money.frequency,100)
  assert.equal(golden.people.payers,100)
  assert.equal(golden.series[0].revenue,2300000)
  const empty = await report("period=custom&from=1900-01-01&to=1900-01-01")
  assert.equal(empty.money.average,null)
  assert.equal(empty.money.frequency,null)
  assert.equal(empty.money.linked,0)
  const start = performance.now()
  const first = await read("customers", { q: "ليلى" })
  assert.equal(first.people.length,20)
  for(const q of ["crm+100@example.test","123","ZZZAABAA","ليلى"]) {
    const result=await read("customers",{q,level:"legacy:0",month:"2",spend:"0"})
    assert.ok(result.people.length,q)
    assert.ok(result.people.every(p=>p.rank===0 && !p.birthday && !p.phone))
  }
  assert.equal((await read("customers",{q:"crm+",level:"legacy:2"})).people.length,0)
  await assert.rejects(read("customers",{level:"missing"}),{status:400})
  const second = await read("customers", { q: "ليلى", cursor: first.next })
  assert.equal(
    new Set([...first.people.slice(0, 20), ...second.people.slice(0, 20)].map((x) => x.id)).size,
    40
  )
  console.log("CRM 10k two pages ms", Math.round(performance.now() - start))
  await assert.rejects(read("customers", { q: "changed", cursor: first.next }), { status: 400 })
  for (const sort of ["name", "spend"]) {
    const filter = { sort, spend: "20", month: "2", q: "crm+" }
    const a = await read("customers", filter)
    const b = await read("customers", { ...filter, cursor: a.next })
    assert.equal(new Set([...a.people, ...b.people].map((p) => p.id)).size, 40)
  }
  const {
    rows: [{ revision: catalog }],
  } = await query("select revision from restaurant_catalogs")
  const key = () => randomBytes(32).toString("base64url")
  const save = (action, revision, data, k = key()) =>
    change(cookie, k, { action, confirm: true, revision, catalog, ...data })
  const names = { en: "Treat", fr: "Cadeau", ar: "هدية" }
  const voucher = {
    kind: "fixed",
    value: "10",
    days: "14",
    minimum: "0",
    enabled: true,
    names,
    description: names,
  }
  await assert.rejects(save("reward", first.config.revision, {...voucher,names:{...names,ar:" "}}),{status:400})
  await assert.rejects(save("reward", first.config.revision, {...voucher,kind:"dish",target:"missing-item"}),{status:409})
  await assert.rejects(save("reward", first.config.revision, {...voucher,kind:"percent",value:"100.01"}),{status:400})
  assert.equal((await read("rewards")).config.revision,first.config.revision)
  const race = await Promise.allSettled([
    save("reward", first.config.revision, voucher),
    save("reward", first.config.revision, voucher),
  ])
  if (race.every((r) => r.status === "rejected")) throw race[0].reason
  assert.equal(race.filter((r) => r.status === "fulfilled").length, 1)
  const { config, offers } = await read("rewards")
  const reward = offers.find((v) => v.labels?.en === "Treat").id
  const stamp = (goal) => ({ enabled: true, goal, reward, minimum: "0.001", daily: "1" })
  const { revision } = await save("stamps", config.revision, stamp("3"))
  const member = "crm1"
  const purchase = (i) => query(sale("crm-sale" + i, 1000, "2026-03-0" + i + "T10:00:00Z", { member }))
  await purchase(1)
  await purchase(2)
  const next = await save("stamps", revision, stamp("8"))
  const before = await read("visits", { member })
  assert.equal(before.detail.card.goal, 3)
  assert.equal(before.detail.card.credits, 2)
  const matching = {q:"crm+1@", joined:"1970-01-01", last:"2026-03-02", stamps:"2", spend:"2", level:"legacy:0", month:"2"}
  assert.deepEqual((await read("customers",matching)).people.map(p=>p.id),[member])
  for(const exclude of [{last:"2026-03-03"},{joined:"1971-01-01"},{stamps:"3"},{spend:"2.001"},{available:true}]){
    assert.equal((await read("customers",{...matching,...exclude})).people.length,0)
  }
  const overview=(await read("summary",{member})).detail
  assert.equal(overview.card.frozen,true)
  assert.equal(overview.finances.collected,"2000")
  assert.equal(overview.finances.paid,2)
  assert.equal(overview.points.balance,"260")
  assert.equal(overview.points.welcome,250)
  assert.equal(before.detail.visits[0].collected,"1000")
  assert.equal(before.detail.visits[0].items[0].net,"1000")
  const {audience}=load("../../features/communications/audience.ts")

  const closeToGoal=await withDatabaseTransaction(tx=>tx.execute(sql`select from (${audience({segment:"stamps",amount:1},Date.now(),"Africa/Tunis")}) a where id='crm1'`))
  assert.equal(closeToGoal.rows.length,1)
  assert.equal(before.detail.visits.length, 2)
  assert.equal(before.people[0].spend, "2000")
  await purchase(3)
  assert.equal((await read("visits", { member })).detail.card.goal, 8)
  const frozen = await report("period=custom&from=2026-03-01&to=2026-03-03")
  assert.equal(frozen.money.qualifying,3000)
  assert.equal(frozen.people.repeat,1)
  assert.equal(frozen.stamps.goal,8)
  assert.equal(frozen.stamps.earned,3)
  assert.equal(frozen.stamps.cycles,1)
  assert.equal(frozen.awards.find(a=>a.origin==="stamp").issued,1)
  assert.equal(frozen.money.qualifying,Number((await read("summary",{member})).people[0].spend))
  const k = key(),
    cmd = { member, reward, memberRevision: "1" }
  await save("gift", next.revision, cmd, k)
  await save("gift", next.revision, cmd, k)
  await assert.rejects(save("gift", next.revision, { ...cmd, member: "crm2" }, k), { status: 409 })
  assert.deepEqual((await read("customers",{q:"crm+1@", available:true})).people.map(p=>p.id),[member])
  // A missing history row before commit is not permission to recreate a lost gift.
  const other = "crm2"
  const initial = await read("gift", { member: other })
  const attempt = { member: other, memberRevision: initial.people[0].revision, reward }
  const originalKey = key()
  await save("gift", next.revision, attempt, originalKey)
  const fresh = await read("gift", { member: other })
  assert.equal(fresh.lastGift.delivery,"queued")
  assert.equal(fresh.lastGift.state,"available")
  assert.ok(Number(fresh.lastGift.expires_at)>Number(fresh.lastGift.created_at))
  const repeat = { ...attempt, memberRevision: fresh.people[0].revision }
  await assert.rejects(save("gift", next.revision, repeat), { status: 409 })
  await assert.rejects(save("gift", next.revision, attempt), { status: 409 })
  await assert.rejects(save("gift", next.revision, { ...repeat, previousGift: "wrong" }), { status: 409 })
  const additional = { ...repeat, previousGift: fresh.lastGift.id }
  await assert.rejects(save("gift",next.revision,{...additional,expectedDay:"2001-01-01"}),{status:409})
  const giftRace=await Promise.allSettled([save("gift",next.revision,additional),save("gift",next.revision,additional)])
  assert.equal(giftRace.filter(r=>r.status==="fulfilled").length,1)
  assert.equal(giftRace.find(r=>r.status==="rejected").reason.status,409)
  const recovered=await read("gift",{member:other,receipt:fresh.lastGift.revision})
  assert.equal(recovered.received.id,fresh.lastGift.id)
  assert.notEqual(recovered.lastGift.id,fresh.lastGift.id)
  await save("gift", next.revision, attempt, originalKey)
  const updated = await read("gift", { member: other })
  assert.notEqual(updated.lastGift.id, fresh.lastGift.id)
  await assert.rejects(save("gift", next.revision, {
    ...additional, memberRevision: updated.people[0].revision,
  }), { status: 409 })
  assert.equal((await query("select id from issued_rewards where member_id=$1 and origin='manual'", [other])).rowCount, 2)
  const correction = {
    member,
    memberRevision: "2",
    birthday: "2004-02-29",
    reason: "Calendar correction",
  }
  const retry = key()
  await save("correct", next.revision, correction, retry)
  await save("correct", next.revision, correction, retry)
  await assert.rejects(save("correct", next.revision, correction), { status: 409 })
  const after = await read("history", { member })
  assert.equal(after.grants.filter((g) => g.origin === "manual").length, 1)
  assert.equal(after.grants.filter((g) => g.origin === "stamp").length, 1)
  assert.equal(after.people[0].spend, "3000")
  assert.equal((await query("select * from activity_events where action='club.correct'")).rowCount, 1)
  for(const [birthday,reason] of [["2004-02-29","same"],["2027-02-29","invalid"],["9999-01-01","future"],["2000-02-29","  "],["2000-02-29","x".repeat(501)]]) {
    const d=await read("birthday",{member})
    await assert.rejects(async()=>save("correct",next.revision,{member,memberRevision:d.people[0].revision,birthday,reason}),{status:400})
  }
  const corrected = await read("birthday", { member })
  assert.equal(corrected.detail.corrections[0].before, "2000-02-29")
  assert.equal(corrected.detail.corrections[0].after, "2004-02-29")
  // Earn a current, unexpired card under the replacement goal, then disable it.
  for(let i=0;i<8;i++){
    const when=new Date(Date.now()-(8-i)*86400000).toISOString()
    await query(sale("mail-card-"+i,i===7?155000:1000,when,{member:"crm8"}))
  }
  const disabled = await save("stamps", next.revision, { enabled: false })
  await purchase(4)
  const without = await read("summary", { member })
  assert.equal(without.detail.card, undefined)
  assert.equal(without.people[0].spend, "4000")
  const tiers = without.tiers.map((t) => ({
    level:t.level,archived:false,rank: t.rank,
    names,
    benefits: names,
    material: "ivory",
    color: "",
    rate: t.rank===1?"8":String(t.bps / 100),
    threshold: String(Number(t.threshold) / 1000),
  }))
  tiers.push({ ...tiers[0],level:null, threshold: "700", rate: "14", rank: tiers.length })
  const levelToken=(await read("loyalty",{levelPreview:tiers})).levelReview.token
  await assert.rejects(
    save("tiers", disabled.revision, {impact:levelToken,
      tiers: tiers.map((t, i) => (i === 1 ? { ...t, rate: "99" } : t)),
    }),
    { status: 409 }
  )
  const published = await save("tiers", disabled.revision, { tiers,impact:levelToken })
  assert.equal((await read("loyalty")).tiers.at(-1).bps, 1400)
  const today = without.config.today
  const global = await save("birthday", published.revision, {
    mode: "relative",
    prior: "0",
    following: "0",
    reward,
  })
  await save("correct", global.revision, {
    member,
    memberRevision: "3",
    birthday: "2000" + today.slice(4),
    reason: "Check annual award",
  })
  const issued = async () =>
    (
      await query(
        "select id,reward,expires_at from issued_rewards where member_id='crm1' and origin='birthday'"
      )
    ).rows
  const birthday = await issued()
  assert.equal(birthday.length, 1)
  assert.equal((await read("birthday",{member})).detail.annual.find(a=>a.year===Number(today.slice(0,4))).state,"available")
  await save("override", global.revision, { member, memberRevision: "4", mode: "off" })
  // Mirror currentAccount and prepare_birthday on a separate wallet connection.
  await query("begin")
  await query("select id from members where id=$1 for update", [member])
  const writer = save("override", global.revision, { member, memberRevision: "5", mode: "inherit" })
  try {
    const deadline = Date.now() + 5000
    while (!(await query(`select 1 from pg_stat_activity
      where pg_backend_pid() = any(pg_blocking_pids(pid))`)).rowCount) {
      assert.ok(Date.now() < deadline, "staff writer must reach member lock")
    }
    await query("select id from birthday_policies where id=$1 for share nowait", [member])
    await query("select prepare_birthday($1,clock_timestamp(),'Africa/Tunis')", [member])
  } finally {
    await query("rollback")
    await writer
  }
  await save("correct", global.revision, {
    member,
    memberRevision: "6",
    birthday: "1996" + today.slice(4),
    reason: "Year only",
  })
  assert.deepEqual(await issued(), birthday)
  const changed = await save("reward", global.revision, {
    ...voucher,
    definition: offers.find((v) => v.id === reward).definition,
    value: "20",
  })
  const previousGift = (await read("gift", { member })).lastGift.id
  await assert.rejects(save("gift", changed.revision, { member, memberRevision: "7", reward, previousGift }), {
    status: 409,
  })
  assert.deepEqual(await issued(), birthday)
  const newer = (await read("rewards")).offers.find((o) => o.latest && o.labels?.en === "Treat")
  const library = await read("rewards")
  const usage = library.usage.find(u=>u.definition===newer.definition)
  assert.ok(Number(usage.issued)>0 && usage.earlier)
  const filtered = await read("history",{definition:newer.definition,origin:"birthday"})
  assert.ok(filtered.grants.length && filtered.grants.every(g=>g.origin==="birthday"&&g.value==="10000"))
  assert.equal((await read("history",{q:"Nobody-matches-this-reward"})).grants.length,0)
  await assert.rejects(read("history",{day:"2026-02-30"}),{status:400})
  const { checkCampaigns }=await import("./campaigns.mjs")
  await checkCampaigns(query,cookie,newer.id,key)
  await save("availability", changed.revision, { definition: newer.definition, enabled: false })
  assert.deepEqual(await issued(), birthday)
  const archived = (await read("rewards")).config.revision
  await assert.rejects(save("gift",archived,{member,memberRevision:"7",reward:newer.id,previousGift}),{status:409})
  const restore = {...voucher,definition:newer.definition,value:"20"}
  const results = await Promise.allSettled([save("reward",archived,restore),save("reward",archived,restore)])
  assert.equal(results.filter(r=>r.status==="fulfilled").length,1)
  assert.deepEqual(await issued(),birthday)
  assert.ok((await read("rewards")).offers.some(o=>o.latest&&o.enabled&&o.definition===newer.definition&&o.id!==newer.id))
  // Only permanently retired targets qualify. Preserve the old award as evidence.
  await query(`update restaurant_catalogs set payload=jsonb_set(payload::jsonb,'{items}', '[{"id":"lost","name":{"en":"Original"},"available":true}]')::text;
   insert into reward_versions(id,definition,version,kind,target,days) values ('lost','lost',1,'dish','lost',2);
   select issue_gift('crm1','lost','manual','retired',clock_timestamp(),'Africa/Tunis');
   insert into reward_definitions values ('exchange',true);
   insert into reward_versions(id,definition,version,kind,value,days) values ('exchange','exchange',1,'fixed',2000,30)`)
  const current = (await read("rewards")).config.revision
  const original = (await query("select id,expires_at from issued_rewards where source='retired'"))
    .rows[0]
  const replace = {
    member,
    memberRevision: "7",
    reward: "exchange",
    original: original.id,
    reason: "Removed dish",
  }
  await assert.rejects(save("replace", current, replace), { status: 409 })
  await query("update restaurant_catalogs set payload=jsonb_set(payload::jsonb,'{items}','[]')::text")
  const request = key()
  await assert.rejects(async () => save("replace", current, { ...replace, reason: "" }), {
    status: 400,
  })
  await save("replace", current, replace, request)
  await save("replace", current, replace, request)
  await assert.rejects(save("replace", current, { ...replace, memberRevision: "8" }), { status: 409 })
  assert.deepEqual(
    (await query("select expires_at from issued_rewards where reward='exchange'")).rows,
    [{ expires_at: original.expires_at }]
  )
  assert.equal((await read("summary", { member })).people[0].spend, "4000")
  const prior = await read("loyalty")
  const step = {id:"new:"+crypto.randomUUID(),active:true,threshold:350,reward:"exchange"}
  const futureStep = {...step,id:"new:"+crypto.randomUUID(),threshold:355}
  const program={...prior.program,steps:[...prior.program.steps,step,futureStep]}
  const preview=async()=> (await read("loyalty",{preview:program})).audience
  const firstPreview=await preview()
  await query(sale("qualification",22000,"2027-02-02",{member:"crm2"}))
  const impact=await preview()
  assert.equal(impact.length,2)
  assert.equal(impact.find(x=>x.id===step.id).count,firstPreview.find(x=>x.id===step.id).count+1)
  const choices={[step.id]:"include",[futureStep.id]:"future"}
  const payload={program,impact,choices}
  const rev=prior.config.revision
  await assert.rejects(save("points",rev,{...payload,impact:firstPreview}),{status:409})
  await assert.rejects(save("points",rev,{...payload,choices:{}}),{status:400})
  await assert.rejects(save("points",rev,{...payload,program:{...program,steps:[...program.steps,futureStep]}}),{status:400})
  const publishKey=key()
  const saved=await save("points",rev,payload,publishKey)
  assert.deepEqual(await save("points",rev,payload,publishKey),saved)
  const grants=async()=> (await query("select source,expires_at,live_award(id) state from issued_rewards where member_id='crm2' and origin='points' order by source")).rows
  const awarded=await grants()
  assert.equal(awarded.length,1)
  assert.equal(awarded[0].source,step.id)
  await query(sale("higher",1000,"2027-02-03",{member:"crm2"}))
  assert.deepEqual(await grants(),awarded)
  const edited={...program,steps:program.steps.map(s=>s.id===step.id?{...s,threshold:900}:s)}
  await save("points",saved.revision,{program:edited,impact:[],choices:{}})
  assert.deepEqual(await grants(),awarded)
  await query(`insert into payment_reversals(id,payment_id,created_at,device_id,command_id,amount_millimes,reason)
    select id,id,created_at+1,device_id,'undo-qualified',amount_millimes,'fixture' from payments where id='qualification'`)
  assert.equal((await grants())[0].state,"void")
  await query(sale("requalified",22000,"2027-02-04",{member:"crm2"}))
  assert.equal((await grants()).length,2)
  assert.deepEqual((await grants()).find(g=>g.source===step.id),awarded[0])
  const update = async (patch) => {
    const {program,config}=await read("loyalty")
    return save("points",config.revision,{program:{...program,...patch},impact:[],choices:{}})
  }
  await query("update reward_definitions set enabled=false where id='exchange'")
  await update({welcome:270})
  await update({rate:6})
  await assert.rejects(update({steps:edited.steps.map(s=>s.id===step.id?{...s,threshold:901}:s)}),{status:409})
  await update({active:false})
  await assert.rejects(update({active:true}),{status:409})
  await query("update reward_definitions set enabled=true where id='exchange'")
  await update({active:true})
  const stamps = async (id) => {
    const {config,pending}=await read("loyalty")
    return save("stamps",config.revision,id?{...stamp("8"),reward:id,pending:pending.token}:{enabled:false})
  }
  await stamps("exchange")
  await stamps()
  await query("insert into reward_versions(id,definition,version,kind,value,days) values ('exchange2','exchange',2,'fixed',3000,30)")
  assert.equal((await read("loyalty")).paused.reward,"exchange")
  await stamps("exchange")
  await stamps()
  await stamps("exchange2")
  await stamps()
  await assert.rejects(stamps("exchange"),{status:409})
  await query("update reward_definitions set enabled=false where id='exchange'")
  await assert.rejects(stamps("exchange2"),{status:409})
  // Restoring a catalog ID cannot revive a retired immutable target.
  for (const kind of ["dish","category"]) {
    const id = "paused-" + kind
    const payload = JSON.stringify({
      items: [{ id, category:id, name:names, available:true }],
      categories: [{id, name:names}],
    })
    const catalogFixture = value => query("update restaurant_catalogs set payload=$1 where id=1",[value])
    await catalogFixture(payload)
    await query("insert into reward_definitions values($1,true)",[id])
    await query("insert into reward_versions(id,definition,version,kind,target,days) values($1,$1,1,$2,$1,30)",[id,kind])
    await stamps(id)
    const current = await read("loyalty")
    await assert.rejects(save("stamps",current.config.revision,{enabled:false,catalog:catalog+1}),{status:409})
    await stamps()
    await assert.rejects(save("stamps",current.config.revision,{enabled:false}),{status:409})
    await catalogFixture('{"items":[],"categories":[]}')
    await catalogFixture(payload)
    assert.equal((await read("loyalty")).paused.reward,id)
    await assert.rejects(stamps(id),{status:409})
  }
  const blank = async () => {
    const {config}=await read("loyalty")
    await save("stamps",config.revision,{...stamp("8"),reward:""})
  }
  await blank()
  await stamps()
  assert.equal((await read("loyalty")).paused.reward,null)
  await blank()
  assert.deepEqual((await grants()).find(g=>g.source===step.id),awarded[0])
  console.log("PASS withdrawn references, reactivation, retained version, stale publication, retired dish and category, no reward")
  console.log("PASS authoritative impact drift, future crossing, frozen grant threshold, publication replay")
  console.log("PASS CRM, frozen terms, replay, audit and publication race")
  const { publicationMail } = await import("./level-mail.mjs")
  await publicationMail(query, read, save, key)
  await checkIssuedVersion({ query, read, save, voucher, withDatabaseTransaction })
}
async function checkIssuedVersion({ query, read, save, voucher, withDatabaseTransaction }) {
  const { wallet } = load("../../features/loyalty/wallet.ts")
  const { rewardQuote } = load("../../features/loyalty/quote.ts")
  const member = "crm9997"
  const latest = async () => (await read("rewards")).offers.find(o => o.latest && o.labels?.en === "Original terms")
  const names = { en: "Original terms", fr: "Conditions initiales", ar: "الشروط الأصلية" }
  const first = await save("reward", (await read("rewards")).config.revision, {
    ...voucher, names, minimum: "12", value: "5",
  })
  const version = await latest()
  await save("gift", first.revision, { member, memberRevision: "1", reward: version.id })
  const second = await save("reward", first.revision, {
    ...voucher, names, definition: version.definition, minimum: "30", value: "8",
  })
  const revised = await latest()
  assert.notEqual(version.id, revised.id)
  await save("gift", second.revision, { member: "crm9998", memberRevision: "1", reward: revised.id })
  const awards = id => withDatabaseTransaction(tx => wallet(tx, id))
  const [original] = await awards(member)
  const [current] = await awards("crm9998")
  assert.deepEqual([original.state, original.value, original.min], ["available", 5000, 12000])
  assert.deepEqual([current.state, current.value, current.min], ["available", 8000, 30000])
  const cart = [{ id: "line", quantity: 1, unit: 23200, extras: 0 }]
  assert.equal(rewardQuote(cart, original).discount, 5000)
  assert.equal(rewardQuote(cart, current), null)
  const directory = async () => (await read("customers", { q: "crm+9997@", available: true })).people
  const history = async () => (await read("history", { member })).grants.find(g => g.id === original.id)
  assert.deepEqual((await directory()).map(p => p.id), [member])
  const summary = await read("summary", { member })
  assert.equal(summary.grants[0].id, original.id)
  assert.equal((await history()).minimum, "12000")
  await save("availability", second.revision, { definition: version.definition, enabled: false })
  assert.equal((await history()).state, "available")
  await query(`insert into reward_holds(award,member_id,token,draft,created_at,lease_end)
    values ($1,$2,'crm-version-hold','{}',$3,$4)`, [original.id, member, Date.now(), Date.now()+60000])
  assert.equal((await history()).state, "held")
  assert.deepEqual(await directory(), [])
  assert.equal((await read("summary", { member })).grants.length, 0)
  await query("delete from reward_holds where award=$1", [original.id])
  await query(sale("original-terms", 23200, new Date().toISOString(), {
    member, award: original.id, discount: 5000,
  }))
  const visit = (await read("visits", { member })).detail.visits[0]
  assert.deepEqual([visit.discount, visit.tender], ["5000", "18200"])
  const lookup = { member, redemption: original.id, visit: visit.visit_id }
  assert.equal((await history()).visit, visit.visit_id)
  assert.deepEqual((await read("visits", lookup)).detail.visits, [visit])
  for (const mismatch of [{member:"crm9998"}, {visit:"absent"}, {redemption:"absent"}])
    assert.deepEqual((await read("visits", {...lookup,...mismatch})).detail.visits, [])
  assert.equal((await history()).state, "spent")
  assert.equal((await awards(member))[0].state, "spent")
  assert.deepEqual(await directory(), [])
  await query(`insert into payment_reversals(id,payment_id,created_at,device_id,command_id,amount_millimes,reason)
    select id,id,${Date.now()},device_id,'undo-original',amount_millimes,'fixture' from payments where id='original-terms'`)
  assert.equal((await history()).visit,null)
  assert.deepEqual((await read("visits",lookup)).detail.visits,[])
  const instant = new Date().toISOString()
  await query(sale("original-redeemed",23200,instant,{member,award:original.id,discount:5000}))
  await query(Array.from({length:42},(_,i)=>sale("original-"+i,23200,instant,{member})).join("\n"))
  const effective = await history()
  assert.equal(effective.visit,"original-redeemed")
  assert.equal(effective.restored,true)
  assert.deepEqual((await read("visits",lookup)).detail.visits,[])
  const exact = await read("visits",{...lookup,visit:effective.visit})
  assert.deepEqual(exact.detail.visits.map(v=>[v.visit_id,v.discount,v.tender]),[["original-redeemed","5000","18200"]])
  console.log("PASS CRM original voucher after revision, withdrawal, reservation, wallet quote and redemption")
}
