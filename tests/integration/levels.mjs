import assert from "node:assert/strict"
import pg from "pg"
import { drizzle } from "drizzle-orm/node-postgres"
import { migrate } from "drizzle-orm/node-postgres/migrator"
import "../support/register-types.mjs"
import { createRequire } from "node:module"
import { sale } from "./loyalty.mjs"

export async function checkLevels(config, prefix) {
  const pool = new pg.Pool(config)
  const db = drizzle({ client: pool })
  const install = (migrationsFolder = "drizzle") =>
    migrate(db, { migrationsFolder, migrationsSchema: "public" })
  const q = (s) => pool.query(s)
  try {
    await install(prefix)
    await q(`insert into loyalty_policies(id) values ('before');
 insert into tier_versions(id,policy,rank,threshold,bps) select id||'before','before',rank,threshold,bps from tier_versions where policy='initial';
 insert into tier_versions(id,policy,rank,threshold,bps,presentation) values('reserve','before',3,900000,1250,'{"material":"silver","color":"#eeeeee"}');
 update club_settings set policy='before',revision=revision+1;
 insert into members(id,created_at,email,email_key,full_name,phone,birthday,language,code,updated_at)
 values ('m',1,'m@test','m@test','Alice','123','2000-01-01','en','ABCDEFAA',1),
 ('b',1,'b@test','b@test','Bob','123','2000-01-01','fr','ABCDEFAB',1)`)
    await q(sale("silverPaid", 160000, "2020-01-01"))
    await q(sale("legacySpend", 75000, "2020-01-02", { member: "b" }))
    await q(`insert into loyalty_policies(id) values ('legacy');
      insert into tier_versions(id,policy,rank,threshold,bps,presentation)
      select id||'v','legacy',rank,case when rank=1 then 70000 else threshold end,bps,presentation
      from tier_versions where policy='before';
      update club_settings set policy='legacy',revision=revision+1`)
    await q("create table level_grants(collision int)")
    await assert.rejects(install())
    assert.equal(
      (await q("select count(*) from __drizzle_migrations")).rows[0].count,
      "10"
    )
    await q("alter table level_grants rename to probe")
    await install()
    await install()
    assert.equal(
      (
        await q(
          "select presentation->>'color' c from tier_versions where level='legacy:3'"
        )
      ).rows[0].c,
      "#eeeeee"
    )
    const { levelImpact } = createRequire(import.meta.url)(
      "../../features/admin/club/level-impact.ts"
    )
    const schedule = async () =>
      (
        await q(
          "select level,rank,bps,threshold::int,archived from tier_versions where policy=(select policy from club_settings) order by rank"
        )
      ).rows
    const preview = await levelImpact(db, await schedule())
    await q(`insert into loyalty_policies(id) values ('rename');
      insert into tier_versions(id,policy,level,rank,threshold,bps,archived,presentation)
      select id||'rename','rename',level,rank,threshold,bps,archived,'{"names":{"en":"Steel"}}'
      from tier_versions where policy='legacy';
      update club_settings set policy='rename',revision=revision+1`)
    const actual = (await q("select member_rank('b') as rank")).rows[0].rank
    console.log(
      "Legacy 75000 rename predicted and actual",
      preview.promotions,
      actual
    )
    const evidence = async () =>
      (
        await q(
          "select (select count(*) from tier_events) events,(select count(*) from level_grants) grants,(select count(*) from mail_jobs where purpose='tier') jobs"
        )
      ).rows[0]
    const untouched = await evidence()
    for (const [n, metadata] of [
      { benefits: { en: "Lunch" } },
      { material: "rose" },
      { color: "#ABCDEF", material: "custom" },
      { names: { ar: "فضي", fr: "Argent" } },
      null,
    ].entries()) {
      const review = await levelImpact(db, await schedule())
      assert.deepEqual(
        [
          review.promotions,
          review.increases,
          review.retained,
          review.protected,
        ],
        [0, 0, 0, 0]
      )
      const id = "visual" + n
      await pool.query("insert into loyalty_policies(id) values ($1)", [id])
      await pool.query(
        `insert into tier_versions(id,policy,level,rank,threshold,bps,archived,presentation)
       select id||$1,$1,level,rank,threshold,bps,archived,coalesce($2::jsonb,presentation)
       from tier_versions where policy=(select policy from club_settings)`,
        [id, metadata]
      )
      await pool.query(
        "update club_settings set policy=$1,revision=revision+1",
        [id]
      )
      assert.deepEqual(await evidence(), untouched)
    }
    const state = async (member = "m") =>
      (
        await q(
          `select t.level,r.bps from club_settings c join tier_versions t on t.policy=c.policy and t.rank=member_rank('${member}') join tier_versions r on r.id=level_rate('${member}',t.id)`
        )
      ).rows[0]
    const publish = (
      id,
      bps,
      threshold = 150000,
      archived = false,
      gold = 500000
    ) =>
      q(`
 insert into loyalty_policies(id) values ('${id}');
 insert into tier_versions(id,policy,level,rank,threshold,bps,archived) values
 ('${id}0','${id}','legacy:0',0,0,0,false),
 ('${id}1','${id}','bronze',1,75000,250,false),
 ('${id}2','${id}','legacy:1',2,${threshold},${bps},${archived}),
 ('${id}3','${id}','legacy:2',3,${gold},600,false),
 ('${id}4','${id}','legacy:3',4,900000,1250,false);
 update club_settings set policy='${id}',revision=revision+1`)
    const silver = { level: "legacy:1", bps: 800 }
    const [opening, close] = sale("pinned", 23200, "2020-01-02", {
      tier: "silverbeforevrenamevisual0visual1visual2visual3visual4",
      discount: 1160,
    }).split("INSERT INTO visit_tables")
    await q(opening)
    await publish("higher", 800, 250000)
    const jobs = (
      await q("select id from mail_jobs where purpose='tier' and member_id='b'")
    ).rows
    console.log("Bronze publication jobs", jobs.length)
    assert.equal(actual, 0)
    assert.equal(preview.promotions, 0)
    assert.equal(jobs.length, 1)
    await q(`insert into payment_reversals(id,payment_id,created_at,device_id,command_id,amount_millimes,reason)
      select id,id,created_at+1,device_id,'undo-legacy',amount_millimes,'fixture' from payments where id='legacySpend'`)
    assert.equal(
      (
        await pool.query("select status from mail_jobs where id=$1", [
          jobs[0].id,
        ])
      ).rows[0].status,
      "failed"
    )
    const lower = await schedule()
    lower[2].bps = 300
    lower[2].threshold = 150000
    assert.equal((await levelImpact(db, lower)).protected, 1)
    await publish("lower", 300)
    assert.deepEqual(await state(), silver)
    await q(
      "INSERT INTO visit_tables" +
        close.replace(
          "FROM club_settings;",
          "FROM visit_policies WHERE visit_id='pinned';"
        )
    )
    assert.equal(
      (
        await q(
          "select tender::int from visit_settlements where visit_id='pinned'"
        )
      ).rows[0].tender,
      22040
    )
    await q(sale("newSilver", 150000, "2025-02-01", { member: "b" }))
    assert.deepEqual(await state("b"), { level: "legacy:1", bps: 300 })
    await q(
      sale("newThree", 23200, "2030-02-02", {
        member: "b",
        tier: "lower2",
        discount: 696,
      })
    )
    await assert.rejects(
      q(sale("bad", 23200, "2030-02-03", { tier: "lower2", discount: 696 })),
      { code: "23514" }
    )
    await q(
      sale("eight", 23200, "2030-02-03", { tier: "lower2", discount: 1856 })
    )
    const archiving = await schedule()
    archiving[2].archived = true
    assert.equal((await levelImpact(db, archiving)).retained, 2)
    await publish("archive", 300, 150000, true)
    assert.deepEqual(await state(), silver)
    const { analytics } = createRequire(import.meta.url)(
      "../../features/admin/operations/analytics.ts"
    )
    const report = async () =>
      (
        await db.transaction((tx) =>
          analytics(tx, new URLSearchParams("period=all"))
        )
      ).tiers
    const dist = await report()
    assert.deepEqual(
      dist.map((t) => t.members),
      [0, 0, 2, 0, 0]
    )
    assert.equal(dist[2].promotions, 2)
    const promoting = await schedule()
    promoting[3].threshold = 180000
    assert.equal((await levelImpact(db, promoting)).promotions, 1)
    await publish("promote", 300, 150000, true, 180000)
    assert.deepEqual(await state(), { level: "legacy:2", bps: 800 })
    assert.equal((await report())[3].members, 1)
    await publish("restore", 300)
    assert.equal((await report())[3].promotions, 1)
    await q(`insert into payment_reversals(id,payment_id,created_at,device_id,command_id,amount_millimes,reason)
 select id,id,created_at+1,device_id,'undo',amount_millimes,'fixture' from payments where id='silverPaid'`)
    assert.deepEqual(await state(), { level: "legacy:0", bps: 0 })
    assert.deepEqual(
      (
        await q(
          "select rate_source,tender::int from visit_settlements where visit_id='eight'"
        )
      ).rows,
      [{ rate_source: "higher2", tender: 21344 }]
    )
    assert.deepEqual(
      (await report()).map((t) => t.members),
      [1, 0, 1, 0, 0]
    )
    await q(sale("repay", 160000, "2030-02-04"))
    assert.deepEqual(await state(), { level: "legacy:1", bps: 300 })
    // Reorder Bronze above held Silver. Its old qualification is still valid,
    // but must not take over the card or generate a promotion.
    const beforeRollback = await evidence()
    const probe = await pool.connect()
    try {
      await probe.query("begin")
      await probe.query(`insert into loyalty_policies(id) values ('reordered');
        insert into tier_versions(id,policy,level,rank,threshold,bps,archived,presentation)
        select id||'next','reordered',level,case rank when 1 then 2 when 2 then 1 else rank end,
          case when rank=1 then 400000 else threshold end,bps,archived,
          '{"names":{"en":"Steel","fr":"Acier","ar":"فولاذ"}}' from tier_versions where policy='restore';
        update club_settings set policy='reordered',revision=revision+1`)
      const local = drizzle({ client: probe })
      const distribution = (
        await analytics(local, new URLSearchParams("period=all"))
      ).tiers
      assert.deepEqual(
        distribution.map((t) => t.members),
        [0, 2, 0, 0, 0]
      )
      assert.equal(distribution[1].names.fr, "Acier")
      assert.equal(
        (await probe.query("select member_rank('m') r")).rows[0].r,
        1
      )
      assert.equal(
        (await probe.query("select from tier_events where tier like '%next'"))
          .rowCount,
        0
      )
      await probe.query(sale("reserveCredit", 900000, "2031-02-01"))
      await probe.query(
        sale("reserveBill", 23200, "2031-02-02", {
          tier: "restore4next",
          discount: 2900,
        })
      )
      assert.deepEqual(
        (
          await probe.query(
            "select discount::int,tender::int from visit_settlements where visit_id='reserveBill'"
          )
        ).rows,
        [{ discount: 2900, tender: 20300 }]
      )
      await probe.query("set constraints all immediate")
    } finally {
      await probe.query("rollback")
      probe.release()
    }
    assert.deepEqual(await evidence(), beforeRollback)
    const proposed = (
      await q(
        "select level,rank,bps,threshold::int,archived from tier_versions where policy='restore' order by rank"
      )
    ).rows
    proposed[2].bps = 900
    let last = 0
    for (const size of [100, 1000, 10000]) {
      await q(`insert into members(id,created_at,email,email_key,full_name,phone,birthday,language,code,updated_at)
        select 'test'||i,1,'test'||i||'@example.org','test'||i||'@example.org','Fixture','123','1990-01-01','en',
        'YZX'||translate(lpad(i::text,5,'0'),'01','AB'),1 from generate_series(${last + 1},${size}) i`)
      last = size
      const start = performance.now()
      const impact = await levelImpact(db, proposed)
      assert.equal(impact.increases, 2)
      const preview = performance.now() - start
      const plan = (
        await q(
          "explain (analyze,format json) select member_rank(id),count(*) from members group by 1"
        )
      ).rows[0]["QUERY PLAN"][0]
      console.log(
        "Levels population, preview ms, rank distribution ms",
        size + 2,
        Math.round(preview),
        plan["Execution Time"]
      )
    }
    const under = await levelImpact(db, proposed)
    for (const [i, spend] of [149999, 150000, 150001].entries()) {
      await q(
        sale("boundary" + i, spend, "2025-01-01", { member: "test" + (i + 1) })
      )
      assert.equal(
        (await state("test" + (i + 1))).level,
        i ? "legacy:1" : "bronze"
      )
    }
    const changed = await levelImpact(db, proposed)
    assert.notEqual(under.token, changed.token)
    const writer = await pool.connect()
    // Block the payment after its member lock and before ledger entry.
    // Publication must account for the payment or the payment must see the new policy.
    const waitForBlock = async () => {
      const until = Date.now() + 5000
      while (
        !(
          await q(
            "select exists(select from pg_stat_activity where " +
              writer.processID +
              "=any(pg_blocking_pids(pid))) waiting"
          )
        ).rows[0].waiting
      )
        assert.ok(
          Date.now() < until,
          "independent writer is blocked on club settings"
        )
    }
    const blocked = async (statement, policy) => {
      await writer.query("begin")
      await writer.query("select id from club_settings for update")
      const pending = q(statement)
      pending.catch(() => {})
      try {
        await waitForBlock()
        await writer.query(
          `update club_settings set policy='${policy}',revision=revision+1`
        )
        await writer.query("commit")
      } finally {
        await writer.query("rollback")
        await pending
      }
    }
    try {
      const started = performance.now()
      await publish("raised", 900, 125000)
      console.log(
        "10k members, simultaneous threshold reduction and increase ms",
        Math.round(performance.now() - started)
      )
      assert.equal((await state("test1")).bps, 900)
      await blocked(
        sale("racing", 140000, new Date().toISOString(), { member: "test4" }),
        "restore"
      )
      assert.equal((await state("test4")).level, "bronze")
      await blocked(
        `insert into payment_reversals(id,payment_id,created_at,device_id,command_id,amount_millimes,reason)
      select id,id,created_at+1,device_id,'undo-race',amount_millimes,'fixture' from payments where id='racing'`,
        "raised"
      )
      assert.deepEqual(await state("test4"), { level: "legacy:0", bps: 0 })
    } finally {
      writer.release()
    }
    console.log(
      "PASS populated 10 to 11, retry, insertion, 5-8-3, protected payment, archive, automatic promotion, reversal and repayment"
    )
  } finally {
    await pool.end()
  }
}
