import assert from "node:assert/strict"
import { createRequire } from "node:module"
import "../support/register-types.mjs"
import pg from "pg"
import { drizzle } from "drizzle-orm/node-postgres"
import { migrate } from "drizzle-orm/node-postgres/migrator"
import { sale } from "./loyalty.mjs"

const undo = (
  id
) => `insert into payment_reversals(id,payment_id,created_at,device_id,command_id,amount_millimes,reason)
 select id,id,created_at+1,device_id,'undo-'||id,amount_millimes,'fixture' from payments where id='${id}'`

const terms = (id, silver, gold, threshold = 500000, base = 0) => `
 insert into loyalty_policies(id) values ('${id}');
 insert into tier_versions(id,policy,rank,threshold,bps) values
 ('${id}0','${id}',0,0,${base}),('${id}1','${id}',1,150000,${silver}),('${id}2','${id}',2,${threshold},${gold});
 update club_settings set policy='${id}',revision=revision+1`

export async function checkOutgoing(config, prefix) {
  const pool = new pg.Pool(config)
  const db = drizzle({ client: pool })
  const q = (s) => pool.query(s)
  const row = async (s) => (await q(s)).rows[0]
  const members = ["pay", "publish"]
  const snapshot = async (member) =>
    row(`select t.level,t.rank,t.bps advertised,r.bps effective,
 (select sum(spend)::int from loyalty_entries where member_id=m.id) spend,
 (select json_agg(json_build_array(e.id,e.tier,e.revoked,e.entry) order by e.created_at,e.id) from tier_events e where e.member_id=m.id) events,
 (select json_agg(json_build_array(g.source,g.qualification) order by source) from level_grants g where g.member_id=m.id) grants,
 (select json_agg(json_build_array(visit_id,tier,rate_source,gross,discount,tender) order by created_at) from visit_settlements where member_id=m.id) receipts,
 (select json_agg(json_build_array(id,status) order by created_at) from mail_jobs where member_id=m.id and purpose='tier') jobs
 from members m cross join club_settings c join tier_versions t on t.policy=c.policy
 join tier_versions r on true where m.id='${member}' and t.rank=member_rank(m.id) and r.id=level_rate(m.id,t.id)`)
  const inspect = async (label) => {
    const data = await Promise.all(members.map(snapshot))
    if (process.env.CLICKMENU_LEVEL_TRACE)
      console.log(JSON.stringify({ label, pay: data[0], publish: data[1] }))
    return data
  }
  try {
    await migrate(db, { migrationsFolder: prefix, migrationsSchema: "public" })
    await q(`insert into reward_versions(id,definition,version,kind,value,days)
      values ('meal','meal',1,'fixed',900,7);
      insert into loyalty_policies(id,goal,reward) values ('custom',1,'meal');
      insert into tier_versions(id,policy,rank,threshold,bps)
        select id||'custom','custom',rank,threshold,bps from tier_versions where policy='initial';
      update club_settings set policy='custom',revision=revision+1;
      insert into points_programs values(1,true,250,1000);
      insert into points_steps values(1,'first',1,'meal',true);
      insert into table_visits(id,created_at,last_activity_at) values('open',1,1)`)
    for (const [i, member] of members.entries()) {
      await q(`insert into members(id,created_at,email,email_key,full_name,phone,birthday,language,code,updated_at)
 values ('${member}',1,'${member}@example.org','${member}@example.org','Fixture','123','1990-01-01','en','ZXCVBNM${"AB"[i]}',1)`)
      await q(sale(member + "Silver", 160000, "2025-01-01", { member }))
      assert.equal((await row(`select member_rank('${member}') r`)).r, 1)
      await q(sale(member + "Gold", 400000, "2025-01-02", { member }))
    }
    const historical = async () => {
      const history = {}
      for (const table of [
        "points_credits",
        "issued_rewards",
        "visit_policies",
        "payments",
        "mail_jobs",
        "settlement_lines",
        "loyalty_entries",
        "command_receipts",
        "visit_settlements",
        "tier_events",
      ]) {
        const { rows } =
          await q(`select to_jsonb(t)-'rate_source'-'schedule_revision' evidence
          from ${table} t order by 1`)
        assert.ok(rows.length, table)
        history[table] = rows
      }
      return history
    }
    const before = await historical()
    await migrate(db, {
      migrationsFolder: "drizzle",
      migrationsSchema: "public",
    })
    assert.deepEqual(await historical(), before)
    assert.equal(
      (await row("select count(*)::int n from __drizzle_migrations")).n,
      11
    )
    for (const s of await inspect("upgrade"))
      assert.deepEqual(
        [s.rank, s.effective, s.spend, s.grants],
        [2, 1000, 560000, null]
      )
    await q(terms("raise", 800, 1000))
    await q(terms("cut", 800, 600))
    for (const s of await inspect("cut"))
      assert.deepEqual([s.rank, s.advertised, s.effective], [2, 600, 1000])
    for (const m of members) await q(undo(m + "Gold"))
    for (const s of await inspect("restore"))
      assert.deepEqual([s.rank, s.effective, s.spend], [1, 800, 160000])
    await q(sale("again", 400000, "2030-01-03", { member: "pay" }))
    await inspect("payment")
    const { levelImpact } = createRequire(import.meta.url)(
      "../../features/admin/club/level-impact.ts"
    )
    const proposed = (
      await q(`select level,rank,bps,archived,
      case when rank=2 then 155000 else threshold::int end threshold
      from tier_versions where policy='cut' order by rank`)
    ).rows
    const impact = await levelImpact(db, proposed)
    await q(terms("drop", 800, 600, 155000))
    const promoted = await inspect("publication")
    assert.equal(impact.promotions, 1)
    assert.equal(impact.increases, 0)
    assert.equal(
      impact.protected,
      promoted.filter((s) => s.effective > s.advertised).length
    )
    assert.deepEqual(
      promoted.map((s) => [s.level, s.rank, s.advertised, s.effective]),
      members.map(() => ["legacy:2", 2, 600, 800])
    )
    for (const [i, s] of promoted.entries()) {
      const member = members[i]
      assert.equal(s.events.length, 4)
      assert.equal(s.events[2][2], s.events[1][0])
      assert.deepEqual(s.grants, [
        ["cut1", s.events[0][0]],
        ["cut2", s.events[1][0]],
        ["raise2", s.events[1][0]],
      ])
      assert.equal(s.jobs.length, 3)
      assert.deepEqual(s.jobs[2], [s.events[3][i ? 0 : 3], "queued"])
      await assert.rejects(
        q(
          sale(member + "wrong", 23200, "2031-01-01", {
            member,
            tier: "drop2",
            discount: 1392,
          })
        ),
        { code: "23514" }
      )
      await q(
        sale(member + "bill", 23200, "2031-01-01", {
          member,
          tier: "drop2",
          discount: 1856,
        })
      )
      const paid = await snapshot(member)
      assert.deepEqual(paid.receipts.at(-1), [
        member + "bill",
        "drop2",
        "cut1",
        23200,
        1856,
        21344,
      ])
      assert.deepEqual(paid.grants, s.grants)
      assert.deepEqual(paid.jobs, s.jobs)
      assert.deepEqual(paid.events, s.events)
    }
    await inspect("settled")
    await q(undo("paybill"))
    await assert.rejects(q(undo("paybill")), { code: "23505" })
    assert.deepEqual((await snapshot("pay")).events, promoted[0].events)
    await q(undo("publishSilver"))
    const removed = await snapshot("publish")
    assert.deepEqual(
      [removed.rank, removed.effective, removed.spend, removed.events.length],
      [0, 0, 21344, 6]
    )
    assert.equal(removed.receipts.at(-1)[5], 21344)
    await q(terms("reset", 800, 600))
    await q(undo("again"))
    const restored = await snapshot("pay")
    assert.deepEqual(
      [restored.rank, restored.effective, restored.spend],
      [1, 800, 160000]
    )
    await inspect("compensated")
    for (const [i, bps] of [600, 800, 1200].entries()) {
      await q(terms("cycle" + i, 800, bps))
      await q(
        sale("repeat" + i, 400000, `203${i + 2}-01-01`, { member: "pay" })
      )
      const earned = await snapshot("pay")
      assert.deepEqual(
        [
          earned.rank,
          earned.advertised,
          earned.effective,
          earned.events.length,
          earned.jobs.length,
        ],
        [2, bps, Math.max(800, bps), 6 + 2 * i, 4 + i]
      )
      assert.deepEqual(earned.grants, restored.grants)
      await q(undo("repeat" + i))
      const back = await snapshot("pay")
      assert.deepEqual(
        [back.rank, back.effective, back.jobs.at(-1)[1]],
        [1, 800, "failed"]
      )
    }
    await inspect("cycles")
    await q(undo("paySilver"))
    assert.equal((await snapshot("pay")).effective, 0)
    await inspect("removed")
    await q(terms("base", 300, 600, 500000, 800))
    await q(sale("fromBase", 160000, "2036-01-01", { member: "pay" }))
    const base = await snapshot("pay")
    assert.deepEqual(
      [base.rank, base.advertised, base.effective],
      [1, 300, 800]
    )
    assert.deepEqual(
      base.grants.filter((g) => !g[1]),
      [["base0", null]]
    )
    await q(undo("fromBase"))
    await q(sale("direct", 550000, "2036-02-01", { member: "pay" }))
    const direct = await snapshot("pay")
    assert.deepEqual(
      [
        direct.rank,
        direct.effective,
        direct.jobs.length - base.jobs.length,
        direct.events.length - base.events.length,
      ],
      [2, 800, 1, 3]
    )
    assert.deepEqual(direct.grants, base.grants)
    await checkConcurrentPromotions(pool, snapshot)
    // Each bill belongs to a new member, so no earlier rate can affect the result.
    for (const [i, [rate, discount]] of [
      [0, 0],
      [300, 696],
      [500, 1160],
      [600, 1392],
      [800, 1856],
      [1000, 2320],
      [1200, 2784],
      [1250, 2900],
    ].entries()) {
      const member = "bill" + i
      await q(terms("rate" + i, 300, 600, 500000, rate))
      await q(`insert into members(id,created_at,email,email_key,full_name,phone,birthday,language,code,updated_at)
 values ('${member}',1,'${member}@example.org','${member}@example.org','Fixture','123','1990-01-01','en','ZXCVBNN${"ABCDEFGH"[i]}',1)`)
      await q(
        sale(member, 23200, "2037-01-01", {
          member,
          tier: rate ? "rate" + i + "0" : null,
          discount,
        })
      )
      const bill = await snapshot(member)
      assert.deepEqual(bill.receipts[0].slice(3), [
        23200,
        discount,
        23200 - discount,
      ])
      assert.equal(bill.spend, 23200 - discount)
      assert.equal(bill.events, null)
      assert.equal(bill.jobs, null)
    }
    await checkInsertion(q, snapshot)
    console.log(
      "PASS outgoing qualifications, payment and publication, compensation cycles, base and eight settlement rates"
    )
  } finally {
    await pool.end()
  }
}

async function checkInsertion(q, snapshot) {
  await q(terms("single", 800, 600))
  await q(`insert into members(id,created_at,email,email_key,full_name,phone,birthday,language,code,updated_at)
    values ('limit',1,'limit@example.org','limit@example.org','Fixture','123','1990-01-01','en','ZXCVBNMD',1)`)
  await q(sale("limitSilver", 200000, "2025-03-01", { member: "limit" }))
  // Insert 29 levels between Silver and Gold. Every new qualification shares
  // the publication timestamp, but only the highest should own a notice.
  await q(`insert into loyalty_policies(id) values ('maximum');
    insert into tier_versions(id,policy,level,rank,threshold,bps)
      select 'max'||i,'maximum',case when i=31 then 'legacy:2'
        when i<=1 then 'legacy:'||i else 'new:'||i end,i,
        case i when 0 then 0 when 31 then 500000 else 149000+i*1000 end,
        case i when 0 then 0 when 1 then 800 else 600 end
      from generate_series(0,31) i;
    update club_settings set policy='maximum',revision=revision+1`)
  const held = await snapshot("limit")
  assert.deepEqual(
    [held.level, held.rank, held.advertised, held.effective],
    ["new:30", 30, 600, 800]
  )
  assert.equal(held.events.length, 30)
  assert.equal(held.grants, null) // The original Silver event already proves 8%.
  assert.equal(held.jobs.length, 2)
  assert.deepEqual(held.jobs[1], [
    held.events.find((e) => e[1] === "max30")[0],
    "queued",
  ])
  await q(`insert into loyalty_policies(id,goal) values ('stampCopy',5);
    insert into tier_versions(id,policy,level,rank,threshold,bps)
      select id||'copy','stampCopy',level,rank,threshold,bps from tier_versions where policy='maximum';
    update club_settings set policy='stampCopy',revision=revision+1`)
  assert.deepEqual(await snapshot("limit"), held)
  await q(undo("limitSilver"))
  const removed = await snapshot("limit")
  assert.deepEqual(
    [removed.rank, removed.effective, removed.events.length],
    [0, 0, 60]
  )
  assert.ok(removed.jobs.every((j) => j[1] === "failed"))
}

async function checkConcurrentPromotions(pool, snapshot) {
  const q = (statement) => pool.query(statement)
  const member = "race"
  const pay = (id, amount) => sale(id, amount, "2036-03-01", { member })
  await q(terms("ordinary", 500, 1000))
  await q(`insert into members(id,created_at,email,email_key,full_name,phone,birthday,language,code,updated_at)
    values ('race',1,'race@example.org','race@example.org','Fixture','123','1990-01-01','en','ZXCVBNMC',1)`)
  await q(pay("raceLow", 160000))
  await q(pay("raceHigh", 400000))
  await q(terms("both", 800, 600))
  await q(undo("raceHigh"))
  const original = (await snapshot(member)).events.find(
    (e) => e[1] === "ordinary1"
  )[0]

  // Hold the first write uncommitted until the independent connection is
  // demonstrably waiting. Exercise both lock owners without relying on sleeps.
  const overlap = async (first, second) => {
    const client = await pool.connect()
    let pending
    try {
      await client.query("begin")
      await client.query(first)
      pending = q(second)
      pending.catch(() => {})
      const deadline = Date.now() + 10000
      while (
        !(
          await q(
            `select from pg_stat_activity where ${client.processID}=any(pg_blocking_pids(pid))`
          )
        ).rowCount
      )
        assert.ok(Date.now() < deadline, "second writer waits for first")
      await client.query("commit")
    } finally {
      await client.query("rollback")
      client.release()
      await pending
    }
  }
  await overlap(pay("first", 400000), pay("second", 400000))
  const held = await snapshot(member)
  assert.deepEqual(
    [
      held.spend,
      held.rank,
      held.effective,
      held.events.length,
      held.jobs.length,
    ],
    [960000, 2, 800, 4, 3]
  )
  assert.deepEqual(
    held.grants.filter((g) => g[0] === "both1"),
    [["both1", original]]
  )
  await overlap(undo("first"), pay("partial", 1000))
  const partial = await snapshot(member)
  assert.deepEqual(
    [partial.spend, partial.rank, partial.effective],
    [561000, 2, 800]
  )
  assert.deepEqual(partial.events, held.events)
  await overlap(undo("second"), pay("third", 400000))
  const again = await snapshot(member)
  assert.deepEqual(
    [again.rank, again.effective, again.events.length, again.jobs.length],
    [2, 800, 6, 4]
  )
  assert.deepEqual(again.grants, held.grants)
  await q(undo("third"))
  await overlap(terms("reduced", 300, 600, 155000), pay("small", 1000))
  const lower = await snapshot(member)
  assert.deepEqual(
    [
      lower.rank,
      lower.advertised,
      lower.effective,
      lower.spend,
      lower.jobs.length,
    ],
    [2, 600, 800, 162000, 5]
  )
  assert.equal(lower.grants.filter((g) => g[0] === "both1").length, 1)
  await overlap(terms("restoreRace", 300, 600), undo("raceLow"))
  const removed = await snapshot(member)
  assert.deepEqual(
    [removed.rank, removed.effective, removed.spend],
    [0, 0, 2000]
  )
  assert.equal(removed.jobs.filter((j) => j[1] === "queued").length, 0)
  console.log(
    "PASS concurrent promotion, partial reversal, requalification, combined publication and compensation"
  )
}
