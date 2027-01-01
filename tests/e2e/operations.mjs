import assert from "node:assert/strict"
import { createRequire } from "node:module"
import { randomBytes } from "node:crypto"
import { publishStamps } from "./accounting.mjs"

export function distribution(ms) {
  const warm = ms.slice(1).sort((a, b) => a - b)
  const at = (p) => warm[Math.ceil(p * warm.length) - 1] ?? null
  return {
    count: ms.length,
    first: ms[0],
    p50: at(0.5),
    p90: at(0.9),
    p95: at(0.95),
    p99: at(0.99),
    max: at(1),
  }
}

// Scripted commerce calls and minimum evidence for recurring reads.
const required = {
  "POST /api/dine-in/context 200": 21,
  "POST /api/dine-in/orders 201": 45,
  "GET /api/catalog/name 200": 10,
  "GET /api/dine-in/tracking 200": 21,
  "GET /api/me 200": 21,
  "GET /api/admin/dine-in/orders 200": 21,
  "GET /api/admin/dine-in/orders/summary 200": 21,
  "POST /api/admin/operations 200": 107,
  "GET /api/club/session 200": 8,
  "GET /api/admin/settlement 200": 32,
  "POST /api/admin/settlement 200": 20,
  "POST /api/admin/settlement/member 200": 4,
  "POST /api/club/wallet 200": 12,
  "GET /api/admin/club/analytics 200": 2,
  "GET /api/admin/catalog 200": 2,
  "POST /api/dine-in/session 200": 10,
  "POST /api/admin/settlement 409": 10,
}

export function validateRun({
  seconds,
  customers,
  staff,
  tables,
  overlap,
  races,
  endpoints,
}) {
  assert.ok(seconds >= 900 && customers === 80 && staff === 5 && tables === 30)
  assert.ok(overlap >= 20 && races === 10)
  assert.equal(endpoints["POST /api/dine-in/orders 201"]?.count, 45)
  assert.equal(endpoints["POST /api/admin/settlement 409"]?.count, 10)
  // Each conflicting pair is also asserted as [200,409] at its call site.
  assert.equal(endpoints["POST /api/admin/settlement 200"]?.count, 20)
  for (const [op, min] of Object.entries(required))
    assert.ok(endpoints[op]?.count >= min, "Missing coverage " + op)
  const insufficient = []
  for (const [op, v] of Object.entries(endpoints)) {
    if (v.count - 1 < 20) insufficient.push(op)
    if (op === "POST /api/admin/settlement 409") continue
    assert.ok(/ 20[01]$/.test(op), "Unexpected response " + op)
    const read =
      op.startsWith("GET ") || op.startsWith("POST /api/dine-in/context ")
    assert.ok(
      v.count >= 2 &&
        Number.isFinite(v.p95) &&
        v.p95 >= 0 &&
        v.p95 < (read ? 500 : 1000),
      "Warm p95 " + op
    )
  }
  return insufficient
}

const memberCode = (i) => "ABCDEF2" + "ABCDEFGHJK"[i - 20]

// Synthetic identities and grants are scoped to the runner's disposable database.
export async function seedMembers(pool, guests, baseURL) {
  const security = guests && createRequire(import.meta.url)(
    "../../features/members/security.ts"
  )
  await pool.query(`insert into reward_versions(id,definition,version,kind,value,days)
    values ('small','small',1,'fixed',1000,7), ('large','large',1,'fixed',6000,7)`)
  for (let i = 20; i < 30; i++) {
    const id = "diner" + i
    await pool.query(
      `insert into members(id,created_at,email,email_key,full_name,phone,birthday,language,code,updated_at)
      values ($1,1,$2,$2,'Guest Olive','12345678','2000-01-01','en',$3,1)`,
      [id, id + "@example.org", memberCode(i)]
    )
    if (!guests || i === 22 || i === 23) continue
    const token = randomBytes(32).toString("base64url")
    await pool.query(
      "insert into member_sessions(token_digest,member_id,created_at,expires_at) values ($1,$2,$3,$4)",
      [security.sessionDigest(token), id, Date.now(), Date.now() + 3600000]
    )
    await guests[i].context().addCookies([
      {
        url: baseURL,
        name: "__Host-cm-member",
        value: token,
        secure: true,
        httpOnly: true,
        sameSite: "Lax",
      },
    ])
    if (i >= 24)
      await pool.query(
        `insert into issued_rewards(id,member_id,reward,created_at,starts,expires_at,zone,origin,source)
      select $1||id,$1,id,1,1,4102444800000,'Africa/Tunis','manual',$1||id from reward_versions where id in ('small','large')`,
        [id]
      )
  }
}

export async function memberService({
  pool,
  guests,
  staff,
  ids,
  tables,
  send,
  scan,
  transition,
}) {
  const { cartEvidence } = createRequire(import.meta.url)(
    "../../features/loyalty/quote.ts"
  )
  const product = "second-test-dish"
  const items = [{ productId: product, quantity: 1, optionIds: [] }]
  const evidence = cartEvidence([
    {
      id: JSON.stringify([product, []]),
      product,
      category: "test-category",
      quantity: 1,
      unit: 4200,
      extras: 0,
      options: [],
    },
  ])
  const orders = []
  for (let i = 20; i < 30; i++) {
    if (i === 22) await publishStamps(pool, 5)
    const guest = guests[i],
      cashier = staff[i % 5],
      tableId = ids[i].id
    const { claim, account } = await scan(guest, i)
    const cashierLink = i === 22 || i === 23
    assert.equal(!!account, !cashierLink)
    const data = { tableToken: tables[i], claim, account, items }
    if (!cashierLink) await send(guest, "club/session")
    if (i >= 24) {
      for (const size of i < 26 ? ["large", "small"] : ["small", "large"]) {
        const { draft } = await send(guest, "club/wallet", {
          ...data,
          evidence,
          key: "",
          previous: data.hold ?? null,
          award: "diner" + i + size,
          gross: 4200,
          discount: size === "large" ? 4200 : 1000,
        })
        data.hold = draft.token
      }
    }
    const result = await send(guest, "dine-in/orders", data, [201])
    orders.push(result.orderId)
    for (const [revision, status] of [
      "confirmed",
      "preparing",
      "completed",
    ].entries())
      await transition([result], status, revision + 1)
    const review = () => send(cashier, "admin/settlement?tableId=" + tableId)
    let bill = await review()
    const scope = ({
      visitId,
      generation,
      expectedRevision,
      billRevision,
    }) => ({ tableId, visitId, generation, expectedRevision, billRevision })
    if (cashierLink) {
      const lookup = { ...scope(bill), code: memberCode(i) }
      const { match, suffix } = await send(
        cashier,
        "admin/settlement/member",
        lookup
      )
      assert.equal(suffix, "678")
      await send(cashier, "admin/settlement/member", {
        ...lookup,
        match,
        confirmed: true,
      })
      bill = await review()
    }
    assert.equal(bill.membership.suffix, "678")
    const discount = i < 24 || i >= 28 ? 0 : i < 26 ? 1000 : 4200
    const amount = 4200 - discount
    const closing =
      i >= 28
        ? { outcome: "unpaid", reason: "Synthetic walkout" }
        : amount
          ? { outcome: "paid", method: "card" }
          : { outcome: "discounted" }
    const reward = discount
      ? {
          gross: 4200,
          discount,
          choice: bill.rewards.find((r) => r.submitted).key,
        }
      : {}
    await send(cashier, "admin/settlement", {
      ...scope(bill),
      amount,
      confirmed: true,
      ...closing,
      ...reward,
    })
    assert.equal((await scan(guests[30 + i], i)).state, "available")
    console.log("member service", i, closing.outcome, discount)
  }
  for (const p of staff.slice(0, 2)) {
    await send(p, "admin/club/analytics?period=today")
    await send(p, "admin/catalog")
  }
  await auditMembers(pool)
  return orders
}

export async function auditMembers(pool) {
  const { rows } =
    await pool.query(`select m.member_id, m.source, s.kind,s.gross,s.discount,s.tender,s.unresolved,
    coalesce(l.spend,0) spend,coalesce(l.stamps,0) stamps,
    (select count(*) from reward_events r where r.visit_id=s.visit_id and r.action='redeem') uses
    from visit_members m join visit_settlements s using(visit_id,member_id)
    join dine_in_orders v on v.visit_id=s.visit_id join restaurant_tables t on t.id=v.table_id
    left join loyalty_entries l on l.visit_id=s.visit_id where m.member_id like 'diner%' order by t.label::int`)
  assert.equal(rows.length, 10)
  for (const [j, r] of rows.entries()) {
    const d = j < 4 || j >= 8 ? 0 : j < 6 ? 1000 : 4200,
      paid = j < 8 ? 4200 - d : 0
    assert.equal(r.member_id, "diner" + (20 + j))
    assert.equal(r.source, j === 2 || j === 3 ? "cashier" : "automatic")
    assert.deepEqual(
      [
        r.gross,
        r.discount,
        r.tender,
        r.unresolved,
        r.spend,
        r.stamps,
        r.uses,
      ].map(Number),
      [
        4200,
        d,
        paid,
        j >= 8 ? 4200 : 0,
        paid,
        Number(j >= 2 && paid > 0),
        Number(d > 0),
      ]
    )
  }
  assert.equal(
    (await pool.query("select count(*)::int n from reward_holds")).rows[0].n,
    0
  )
  console.log(
    "verified 10 member visits, 42000 gross, 10400 discount, 23200 tender, 8400 unpaid, 4 stamps, 4 uses"
  )
}
