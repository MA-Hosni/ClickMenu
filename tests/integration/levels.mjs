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
      tier: "silverbefore",
      discount: 1160,
    }).split("INSERT INTO visit_tables")
    await q(opening)
    await publish("higher", 800, 250000)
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
    await q(sale("newSilver", 150000, "2030-02-01", { member: "b" }))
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
    await publish("archive", 300, 150000, true)
    assert.deepEqual(await state(), silver)
    await publish("promote", 300, 150000, true, 180000)
    assert.deepEqual(await state(), { level: "legacy:2", bps: 800 })
    await publish("restore", 300)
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
    await q(sale("repay", 160000, "2030-02-04"))
    assert.deepEqual(await state(), { level: "legacy:1", bps: 300 })
    const { levelImpact } = createRequire(import.meta.url)(
      "../../features/admin/club/level-impact.ts"
    )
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
