import assert from "node:assert/strict"
import { mock } from "node:test"
import { createRequire } from "node:module"
const load = createRequire(import.meta.url)

async function checkWalletLimit(query, post, bearer) {
  const { readWallet } = load("../../features/loyalty/wallet-http.ts")
  const { clubHandler } = load("../../features/members/http.ts")
  const { sessionGeneration } = load("../../features/members/security.ts")
  const cookie = "__Host-cm-member=" + bearer
  const wallet = () => post(readWallet, { generation: sessionGeneration(bearer) }, cookie)
  const session = () => clubHandler("session", () => {})(new Request("https://localhost/api/club/session", {
    headers: { cookie, "x-test-ip": "192.0.2.44" },
  }))
  const fixed = Date.now()
  const clock = mock.method(Date, "now", () => fixed)
  try {
    assert.equal((await session()).status, 200)
    await query("UPDATE rate_limits SET count=899 WHERE key LIKE 'clubSession:%'")
    assert.equal((await wallet()).status, 200)
    await query("UPDATE rate_limits SET count=900 WHERE key LIKE 'clubWallet:%'")
    const throttled = await wallet()
    assert.equal(throttled.status, 429)
    assert.equal(throttled.headers.get("retry-after"), String(Math.ceil((60000 - fixed % 60000) / 1000)))
    const last = await session()
    assert.equal(last.status, 200)
    assert.equal((await last.json()).member.email, "a@example.test")
    assert.equal((await session()).status, 429)
    console.log("PASS independent wallet and session saturation on a shared IP")
  } finally {
    clock.mock.restore()
    await query("DELETE FROM rate_limits WHERE key LIKE 'clubWallet:%' OR key LIKE 'clubSession:%'")
  }
}

async function effects(query, visitId) {
  const rows = async (sql) => (await query(sql, [visitId])).rows
  const [visit] =
    await rows(`SELECT v.revision::int, v.bill_revision::int bill, v.closed_at IS NOT NULL closed,
    a.released_at IS NOT NULL released,t.occupancy_generation::int generation
    FROM table_visits v JOIN visit_tables a ON a.visit_id=v.id JOIN restaurant_tables t ON t.id=a.table_id WHERE v.id=$1`)
  const result = {
    ...visit,
    orders: (
      await rows("SELECT id FROM dine_in_orders WHERE visit_id=$1 ORDER BY id")
    ).map((r) => r.id),
    rounds: (
      await rows(
        "SELECT e.target_id FROM activity_events e JOIN dine_in_orders o ON e.target_id=o.id WHERE o.visit_id=$1 AND e.action='ordering.round'"
      )
    ).map((r) => r.target_id),
    links: await rows(
      "SELECT member_id,source,command_id,order_id FROM visit_members WHERE visit_id=$1"
    ),
    commands: await rows(
      "SELECT id,operation,result_revision::int revision FROM command_receipts WHERE resource_id=$1 AND operation IN ('staff.link_member','staff.settle','ordering.reset') ORDER BY operation"
    ),
    activity: await rows(
      "SELECT action,command_id FROM activity_events WHERE target_id=$1 AND action IN ('staff.link_member','staff.settle','ordering.reset') ORDER BY action"
    ),
    events: (
      await rows(
        "SELECT version::int FROM realtime_outbox WHERE aggregate_id=$1 AND event_type='operations.changed' ORDER BY version"
      )
    ).map((r) => r.version),
    payments: (
      await rows("SELECT command_id FROM payments WHERE visit_id=$1")
    ).map((r) => r.command_id),
  }
  return result
}

export async function checkMemberRaces({
  query,
  failAt,
  post,
  staff,
  counter,
  key,
  checkout,
  reset,
  info,
  tableId,
  token,
  coffee,
  current,
  observe,
  sendRound,
  complete,
  close,
  intent,
  race,
}) {
  const { POST } = load("../../app/api/admin/settlement/member/route.ts")
  const { sessionDigest } = load("../../features/members/security.ts")
  const bearer = key()
  await query(`INSERT INTO members(id,created_at,email,email_key,full_name,phone,birthday,language,code,updated_at)
    VALUES ('a',1,'a@example.test','a@example.test','A Guest','123456','2000-01-01','en','ABCDEFGH',1),
           ('b',1,'b@example.test','b@example.test','B Guest','123789','2000-01-01','en','ABCDEFGJ',1)`)
  await query(
    "INSERT INTO member_sessions(token_digest,member_id,created_at,expires_at) VALUES ($1,'a',$2,$3)",
    [sessionDigest(bearer), Date.now(), Date.now() + 600000]
  )
  const next = load("next/server")
  const originalAfter = next.after
  const realtime = process.env.REALTIME_ENABLED
  const old = process.env.MEMBER_OTP_KEY
  process.env.MEMBER_OTP_KEY = Buffer.from(key(), "base64url").toString(
    "base64"
  )
  process.env.CLICKMENU_TEST_ASSOCIATION = "1"
  try {
    await checkWalletLimit(query, post, bearer)
    // Exercise durable invalidation without dispatching to an external provider.
    next.after = () => {}
    process.env.REALTIME_ENABLED = "true"
    // Both stamp configurations use the same release switch.
    delete process.env.CLICKMENU_TEST_ASSOCIATION
    process.env.CLICKMENU_ASSOCIATION_ENABLED = "1"
    const { associationEnabled } = load("../../features/orders/visit-member.ts")
    const { withDatabaseTransaction } = load("../../db/transaction.ts")
    try {
      assert.equal(await withDatabaseTransaction(associationEnabled),true)
      delete process.env.CLICKMENU_ASSOCIATION_ENABLED
      assert.equal(await withDatabaseTransaction(associationEnabled),false)
      process.env.CLICKMENU_ASSOCIATION_ENABLED = "1"
      const { sql } = load("drizzle-orm")
      await assert.rejects(withDatabaseTransaction(async tx => {
        await tx.execute(sql`DELETE FROM club_settings`)
        assert.equal(await associationEnabled(tx),false)
        throw new Error("restore settings fixture")
      }),/restore settings fixture/)
      await query(`INSERT INTO reward_versions(id,definition,version,kind,value,days) VALUES ('test','test',1,'fixed',1000,30);
        INSERT INTO loyalty_policies(id,reward,goal) VALUES ('published','test',10);
        INSERT INTO tier_versions(id,policy,rank,threshold,bps)
          SELECT id||'-published','published',rank,threshold,bps FROM tier_versions WHERE policy='initial';
        UPDATE club_settings SET policy='published',revision=revision+1`)
      assert.equal(await withDatabaseTransaction(associationEnabled),true)
    } finally { delete process.env.CLICKMENU_ASSOCIATION_ENABLED }
    assert.equal(await withDatabaseTransaction(associationEnabled),false)
    process.env.CLICKMENU_TEST_ASSOCIATION = "1"
    for (const rival of [
      "same",
      "other",
      "automatic",
      "automatic-other",
      "payment",
      "reset",
      "round",
    ]) {
      const qr = await observe()
      await complete(await sendRound(coffee, qr, key()))
      const view = await current()
      const { visitId, generation, expectedRevision, billRevision } = view
      assert.equal(view.membership, null)
      const payment = { ...intent(view), tableId }
      if (rival === "same") {
        const body = {
          tableId,
          visitId,
          generation,
          expectedRevision,
          billRevision,
          code: "ABCDEFGH",
        }
        assert.equal((await post(POST, body)).status, 401)
        assert.equal(
          (await post(POST, { ...body, memberId: "b" }, staff)).status,
          400
        )
        assert.equal(
          (await post(POST, { ...body, code: "ABCDEFGK" }, staff)).status,
          404
        )
      }
      const prepare = async (cookie, code) => {
        const body = {
          tableId,
          visitId,
          generation,
          expectedRevision,
          billRevision,
          code,
        }
        const response = await post(POST, body, cookie)
        assert.equal(response.status, 200)
        assert.match(response.headers.get("cache-control"), /private, no-store/)
        const { match } = await response.json()
        const commandKey = key()
        return (id = commandKey) =>
          post(POST, { ...body, match, confirmed: true }, cookie, id)
      }
      const first = await prepare(
        staff,
        rival === "automatic-other" ? "ABCDEFGJ" : "ABCDEFGH"
      )
      const auth = "__Host-cm-member=" + bearer
      const browser = await observe(
        qr.cookie + (rival.startsWith("automatic") ? "; " + auth : "")
      )
      const observer = await observe(auth)
      assert.equal(observer.state, "other")
      assert.equal(observer.account, undefined)
      assert.equal(observer.session.membership, undefined)
      const round = () =>
        post(
          checkout,
          {
            tableToken: token,
            claim: browser.claim,
            account: browser.account,
            items: [{ productId: coffee.id, quantity: 1, optionIds: [] }],
          },
          browser.cookie
        )
      const command = await (await info()).json()
      const other =
        rival === "payment"
          ? () => close(payment)
          : rival === "reset"
            ? () => post(reset, { ...command, confirmed: true }, counter)
            : ["same", "other"].includes(rival)
              ? await prepare(
                  counter,
                  rival === "same" ? "ABCDEFGH" : "ABCDEFGJ"
                )
              : round
      const snapshot = () => effects(query, visitId)
      const before = await snapshot()
      assert.deepEqual(before.links, [])
      if (rival === "same") {
        await failAt("activity_events", first, 503)
        delete process.env.CLICKMENU_TEST_ASSOCIATION
        assert.equal((await current()).membership, false)
        process.env.CLICKMENU_TEST_ASSOCIATION = "1"
        assert.deepEqual(await snapshot(), before)
      }
      const [a, b] = await race(first, other, tableId)
      const after = await snapshot()
      const isRound = other === round
      if (isRound) {
        assert.ok([200, 409].includes(a.status))
        assert.equal(b.status, 201)
        assert.equal(after.orders.length, before.orders.length + 1)
      } else assert.deepEqual([a.status, b.status].sort(), [200, 409])
      const recipient = async () =>
        (
          await query("SELECT member_id FROM visit_members WHERE visit_id=$1", [
            visitId,
          ])
        ).rows
      const expected = a.ok
        ? rival === "automatic-other"
          ? "b"
          : "a"
        : rival === "other"
          ? "b"
          : rival === "same" || rival.startsWith("automatic")
            ? "a"
            : null
      assert.deepEqual(
        await recipient(),
        expected ? [{ member_id: expected }] : []
      )
      const cashier = a.ok || rival === "same" || rival === "other"
      const resetWon = rival === "reset" && b.ok
      const paid = rival === "payment" && b.ok
      const delta =
        Number(cashier) + Number(isRound) + Number(resetWon) + Number(paid)
      assert.equal(after.revision, before.revision + delta)
      assert.equal(after.bill, before.bill + delta - Number(resetWon))
      assert.equal(after.released, paid)
      assert.equal(after.closed, paid)
      assert.equal(after.generation, before.generation + Number(paid))
      assert.equal(after.payments.length, Number(paid))
      const actions = [
        cashier && "staff.link_member",
        resetWon && "ordering.reset",
        paid && "staff.settle",
      ].filter(Boolean)
      assert.deepEqual(
        after.commands.map((c) => c.operation),
        actions
      )
      assert.deepEqual(
        after.activity.map((c) => c.action),
        actions
      )
      assert.deepEqual(
        after.commands.map((c) => c.id),
        after.activity.map((c) => c.command_id)
      )
      for (const cmd of after.commands)
        assert.equal(cmd.revision, before.revision + 1)
      assert.deepEqual(after.events, [
        ...before.events,
        ...Array.from(
          { length: delta - Number(resetWon) },
          (_, i) => before.revision + i + 1
        ),
      ])
      const roundId = isRound ? (await b.json()).orderId : null
      assert.deepEqual(
        after.orders,
        [...before.orders, ...(isRound ? [roundId] : [])].sort()
      )
      assert.deepEqual(after.rounds, isRound ? [roundId] : [])
      assert.deepEqual(
        after.links,
        !expected
          ? []
          : [
              {
                member_id: expected,
                source: cashier ? "cashier" : "automatic",
                order_id: cashier ? null : roundId,
                command_id: cashier ? after.commands[0].id : null,
              },
            ]
      )
      if (rival === "same") {
        const { withDatabaseTransaction } = load("../../db/transaction.ts")
        const { priceVisit } = load("../../features/loyalty/accounting.ts")
        await withDatabaseTransaction(async tx => {
          assert.equal((await priceVisit(tx, visitId)).terms.member, expected)
          // FK checks may proceed, but a competing accounting writer must wait.
          const shared = await query("SELECT id FROM members WHERE id=$1 FOR KEY SHARE NOWAIT", [expected])
          assert.equal(shared.rowCount, 1)
          await assert.rejects(query("SELECT id FROM members WHERE id=$1 FOR NO KEY UPDATE NOWAIT", [expected]), { code: "55P03" })
        })
        assert.equal((await (a.ok ? first : other)()).status, 200)
        assert.deepEqual(await snapshot(), after)
      }
      if (a.ok) {
        assert.equal((await close(payment)).status, 409)
        assert.deepEqual(await snapshot(), after)
      }
      // Reconcile without replaying a mutation, then settle with creation off.
      delete process.env.CLICKMENU_TEST_ASSOCIATION
      if (expected) {
        const mask =
          expected === "a"
            ? { initials: "A… G…", suffix: "456" }
            : { initials: "B… G…", suffix: "789" }
        assert.deepEqual((await current()).membership, mask)
        const publicBill = await observe(auth)
        assert.equal(publicBill.session.membership, undefined)
        assert.deepEqual(await snapshot(), after)
      }
      if (isRound) await complete(roundId)
      const bill = await current()
      if (bill) {
        const id = key()
        const confirm = () => close({ ...intent(bill), tableId },id)
        if (expected) {
          const beforeClose = await snapshot()
          await failAt("loyalty_entries",confirm,503)
          assert.deepEqual(await snapshot(),beforeClose)
          assert.equal((await query("SELECT FROM visit_settlements WHERE visit_id=$1",[visitId])).rowCount,0)
        }
        assert.equal((await confirm()).status,200)
        assert.equal((await confirm()).status,200)
      }
      const credits = await query(`SELECT s.member_id,s.tender=e.spend AND s.member_id=e.member_id AS exact
        FROM visit_settlements s LEFT JOIN loyalty_entries e USING(visit_id) WHERE s.visit_id=$1`,[visitId])
      assert.deepEqual(credits.rows,[{member_id:expected || null,exact:expected ? true : null}])
      assert.equal(await current(), null)
      process.env.CLICKMENU_TEST_ASSOCIATION = "1"
      const closed = await snapshot()
      assert.ok(closed.closed && closed.released)
      assert.equal(closed.generation, before.generation + 1)
      const receipts = closed.commands.filter(
        (c) => c.operation === "staff.settle"
      )
      assert.equal(receipts.length, 1)
      assert.deepEqual(closed.payments, [receipts[0].id])
      assert.deepEqual(
        closed.activity
          .filter((e) => e.action === "staff.settle")
          .map((e) => e.command_id),
        closed.payments
      )
      assert.equal(closed.events.at(-1), closed.revision)
      assert.equal((await first(key())).status, 409)
      assert.deepEqual(await snapshot(), closed)
      assert.deepEqual(
        await recipient(),
        expected ? [{ member_id: expected }] : []
      )
      assert.equal(
        (await query("SELECT id FROM payments WHERE visit_id=$1", [visitId]))
          .rowCount,
        1
      )
      console.log("PASS locked association versus", rival)
    }
    const { reversePayment } = load("../../features/loyalty/accounting.ts")
    const [sale] = (await query(`SELECT payment_id,tender::int,visit_id FROM visit_settlements
      WHERE member_id IN ('a','b') AND tender>0 ORDER BY created_at LIMIT 1`)).rows
    const keys = [key(),key()]
    const reverse = (i,amount=sale.tender) => reversePayment(i?counter:staff,keys[i],sale.payment_id,amount,"Correction")
    await assert.rejects(reverse(0,sale.tender-1),{status:409})
    const attempt = i => reverse(i).catch(e=>{assert.equal(e.status,409);return null})
    const reversed = await race(()=>attempt(0),()=>attempt(1),"loyalty")
    assert.equal(reversed.filter(Boolean).length,1)
    const winner = reversed.findIndex(Boolean)
    assert.equal((await reverse(winner)).resourceId,sale.payment_id)
    await assert.rejects(reverse(winner,sale.tender-1),/idempotency_conflict/)
    assert.deepEqual((await query(`SELECT count(*)::int n,sum(spend)::int spend,sum(stamps)::int stamps
      FROM loyalty_entries WHERE visit_id=$1`,[sale.visit_id])).rows,[{n:2,spend:0,stamps:0}])
    assert.equal((await query("SELECT FROM visit_tables WHERE visit_id=$1 AND released_at IS NOT NULL",[sale.visit_id])).rowCount,1)
    assert.equal((await query("SELECT FROM activity_events WHERE action='staff.reverse' AND target_id=$1",[sale.payment_id])).rowCount,1)
    console.log("PASS full reversal race, partial refusal, lost response, exact replay and retained release")
    // Invalid attempts share the persistent budget with successful lookups.
    let limited = false
    for (let i = 0; i < 65; i++) {
      const result = await post(POST, {}, staff)
      if (result.status === 429) {
        limited = true
        assert.match(result.headers.get("cache-control"), /no-store/)
        break
      }
      assert.equal(result.status, 400)
    }
    assert.ok(limited)
  } finally {
    next.after = originalAfter
    process.env.REALTIME_ENABLED = realtime
    delete process.env.CLICKMENU_TEST_ASSOCIATION
    if (old === undefined) delete process.env.MEMBER_OTP_KEY
    else process.env.MEMBER_OTP_KEY = old
  }
}
