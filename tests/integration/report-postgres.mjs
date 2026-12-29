import "../support/register-types.mjs"
import { createRequire } from "node:module"
import assert from "node:assert/strict"
import pg from "pg"
import { sale } from "./loyalty.mjs"
import { drizzle } from "drizzle-orm/node-postgres"
import { migrate } from "drizzle-orm/node-postgres/migrator"
export async function checkReport(config) {
  const pool = new pg.Pool(config)
  try {
    const db = drizzle({ client: pool })
    await migrate(db, { migrationsFolder: "./drizzle", migrationsSchema: "public" })
    const { analytics } = createRequire(import.meta.url)(
      "../../features/admin/operations/analytics.ts"
    )
    const report = (period = "all") =>
      db.transaction((tx) => analytics(tx, new URLSearchParams("period=" + period)))
    const empty = await report()
    assert.equal(empty.people.registered, 0)
    assert.equal(empty.money.average, null)
    await pool.query(`insert into members(id,created_at,email,email_key,full_name,phone,birthday,language,code,updated_at)
 values ('m',1,'m@test','m@test','Fixture','123','2000-01-01','en','ABCDEFGH',1),
 ('n',1,'n@test','n@test','Other','123','2000-01-01','en','BCDEFGHJ',1)`)
    const none = await report()
    assert.equal(none.people.never, 2)
    assert.equal(none.stamps.goal, 10)
    const period = "custom&from=2024-02-29&to=2024-02-29"
    await pool.query(sale("early", 149999, "2024-02-28T22:59:59Z"))
    const other = await pool.connect()
    try {
      await other.query("begin")
      await other.query(sale("one", 1, "2024-02-28T23:00:00Z"))
      assert.equal((await report(period)).money.linked, 0)
      await other.query("commit")
      const paid = await report(period)
      assert.deepEqual(
        [
          paid.money.linked,
          paid.money.previous,
          paid.money.lifetime,
          paid.people.repeat,
          paid.people.never,
        ],
        [1, 149999, 150000, 1, 1]
      )
      assert.equal(paid.tiers.find((r) => r.rank === 1).members, 1)
      await other.query("begin")
      await other.query(
        "insert into payment_reversals(id,payment_id,created_at,device_id,command_id,amount_millimes,reason) select id,id,1710000000000,device_id,'reverse-one',amount_millimes,'fixture' from payments where id='one'"
      )
      assert.equal((await report(period)).money.linked, 1)
      await other.query("commit")
      const undone = await report(period)
      assert.deepEqual(
        [
          undone.money.linked,
          undone.money.reversed,
          undone.money.lifetime,
          undone.money.average,
          undone.people.repeat,
        ],
        [0, 1, 149999, null, 0]
      )
      assert.equal(undone.tiers[0].members, 2)
    } finally {
      await other.query("rollback")
      other.release()
    }
    const q = (text, params) => pool.query(text, params)
    await q(`insert into reward_versions(id,definition,version,kind,value,days) values('credit','credit',1,'fixed',15000,30);
 insert into loyalty_policies(id,goal,reward) values('spring',2,'credit');
 insert into tier_versions(id,policy,rank,threshold,bps) select 'spring'||rank,'spring',rank,threshold,bps from tier_versions where policy='initial';
 update club_settings set policy='spring',revision=revision+1`)
    const grant = async (key) =>
      (
        await q(
          "select issue_gift('n','credit','manual',$1,'2024-03-01T08:00Z','Africa/Tunis') id",
          [key]
        )
      ).rows[0].id
    const award = await grant("first")
    await q(sale("coupon", 23200, "2024-03-01T10:00Z", { member: "n", award, discount: 15000 }))
    const march = "custom&from=2024-03-01&to=2024-03-31"
    const first = await report(march)
    const manual = (r) => r.awards.find((a) => a.origin === "manual")
    assert.deepEqual(
      [first.money.linked, manual(first).rate, manual(first).cost],
      [8200, 10000, 15000]
    )
    const reverse = (key, date) =>
      q(
        "insert into payment_reversals(id,payment_id,created_at,device_id,command_id,amount_millimes,reason) select id,id,$2,device_id,'reverse-'||id,amount_millimes,'fixture' from payments where id=$1",
        [key, Date.parse(date)]
      )
    await reverse("coupon", "2024-03-01T11:00Z")
    const restored = await report(march)
    assert.deepEqual(
      [
        restored.money.discount,
        restored.money.reversedDiscount,
        restored.stamps.effective,
        manual(restored).restored,
        manual(restored).rate,
      ],
      [0, 15000, 0, 1, 0]
    )
    await q(sale("again", 23200, "2024-03-02T10:00Z", { member: "n", award, discount: 15000 }))
    await reverse("again", "2024-05-01")
    const expired = await report(march)
    assert.deepEqual(
      [manual(expired).expired, manual(expired).cost, expired.money.reversed],
      [1, 0, 16400]
    )
    await q(
      sale("free", 12000, "2024-03-03T10:00Z", {
        member: "n",
        award: await grant("second"),
        discount: 12000,
      })
    )
    const cohort = await report("custom&from=2024-03-01&to=2024-03-01")
    assert.deepEqual(
      [manual(cohort).issued, manual(cohort).redeemed, manual(cohort).cost],
      [2, 1, 0]
    )
    const usage = await report("custom&from=2024-03-03&to=2024-03-03")
    assert.deepEqual([manual(usage).issued, manual(usage).uses, manual(usage).cost], [0, 1, 12000])
    const closed = await report(march)
    assert.deepEqual(
      [closed.money.free, closed.money.average, manual(closed).cost, manual(closed).rate],
      [1, null, 12000, 5000]
    )
    const { closedHistory } = createRequire(import.meta.url)(
      "../../features/admin/operations/history.ts"
    )
    const history = await db.transaction((tx) =>
      closedHistory(tx, new URLSearchParams("from=2024-03-01&to=2024-03-31"))
    )
    assert.equal(
      history.sessions.reduce((sum, v) => sum + v.gross, 0),
      closed.money.gross
    )
    assert.equal(
      history.sessions.reduce((sum, v) => sum + v.collected, 0),
      closed.money.collected
    )
    await q(`insert into restaurant_settings(id,mode,timezone,thresholds,assistance_policy,limits)
  values(1,'open','Europe/Paris','{}','{}','{}') on conflict(id) do update set timezone='Europe/Paris'`)
    for (const [suffix, day, first, last] of [
      ["spring", "2024-03-31", "2024-03-30T23:00Z", "2024-03-31T22:00Z"],
      ["autumn", "2024-10-27", "2024-10-26T22:00Z", "2024-10-27T23:00Z"],
    ]) {
      for (const [i, time] of [
        Date.parse(first) - 1,
        Date.parse(first),
        Date.parse(last) - 1,
        Date.parse(last),
      ].entries()) {
        await q("select issue_gift('m','credit','manual',$1,$2::timestamptz,'Europe/Paris')", [
          suffix + i,
          new Date(time),
        ])
      }
      const result = await report("custom&from=" + day + "&to=" + day)
      assert.equal(manual(result).issued, 2)
      assert.equal(result.zone, "Europe/Paris")
    }
    await q("update members set created_at=$1,updated_at=$1 where id='n'", [
      Date.parse("2024-03-01T00:00Z"),
    ])
    const past = await report(period)
    assert.deepEqual(
      [
        past.people.registered,
        past.people.joined,
        past.money.linked,
        past.tiers.reduce((s, t) => s + t.members, 0),
      ],
      [2, 0, 0, 2]
    )
    assert.equal(past.people.never, 1)
    assert.equal(past.tiers.find((t) => t.rank === 1)?.members ?? 0, 0)
    const publication = Date.parse("2024-05-01T09:00Z")
    const delivered = Date.parse("2024-05-03T09:00Z")
    await q(
      `insert into campaigns(id,created_at,revision,name,content,reward,state,zone,due,cutoff)
      values('may',$1,1,'May lunch','{}','credit','published','Europe/Paris',$2,$1)`,
      [publication, delivered]
    )
    await q(
      `insert into mail_jobs(id,created_at,member_id,purpose,campaign,due,language,status,attempts,updated_at)
      values('may-job',$1,'n','campaign','may',$2,'fr','sent',2,$2)`,
      [publication, delivered]
    )
    const {
      rows: [gift],
    } = await q(
      "select issue_gift('n','credit','campaign','may','2024-05-03T09:00Z','Europe/Paris') id"
    )
    await q(
      sale("may-lunch", 23200, "2024-05-04T10:00Z", {
        member: "n",
        award: gift.id,
        discount: 15000,
        zone: "Europe/Paris",
      })
    )
    const published = await report("custom&from=2024-05-01&to=2024-05-01")
    const [campaign] = published.campaigns
    assert.equal(campaign.publishedOn, "2024-05-01")
    assert.ok(!("id" in campaign) && !("cutoff" in campaign))
    assert.deepEqual(
      [
        campaign.audience,
        campaign.accepted,
        campaign.attempts,
        campaign.issued,
        campaign.redeemed,
        campaign.cost,
        published.money.discount,
      ],
      [1, 1, 2, 1, 1, 15000, 0]
    )
    const spent = await report("custom&from=2024-05-04&to=2024-05-04")
    assert.deepEqual(
      [spent.campaigns.length, spent.money.discount, spent.money.linked],
      [0, 15000, 8200]
    )
    assert.equal((await report(period)).people.never, 0)
    console.log("PASS DST 23/25 hour days")
    await (await import("./report-admission.mjs")).pressure(pool, config)
    console.log(
      "PASS empty, leap midnight, concurrent payment, restorations, expiry, History and compensation"
    )
  } finally {
    await pool.end()
  }
}
