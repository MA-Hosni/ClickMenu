import "server-only"
import { createHash, randomUUID } from "node:crypto"
import { sql } from "drizzle-orm"
import { paymentReversals, settlementLines } from "../../db/schema"
import type { DatabaseTransaction } from "../../db/transaction"
import { ApiError } from "../../lib/api-error"
import { authorizeStaff } from "../admin/auth/staff"
import { runStaffCommand } from "../admin/operations/commands"
import { wallet, publicAward } from "./wallet"
import { quote, rewardQuote } from "./quote"

type Tx = DatabaseTransaction

export async function lockCalendar(tx: Tx) {
  const { rows } = await tx.execute<{ timezone: string }>(sql`SELECT timezone FROM restaurant_settings WHERE id=1 FOR SHARE`)
  await tx.execute(sql`SELECT id FROM club_settings WHERE id=1 FOR SHARE`)
  return rows[0]?.timezone ?? "Africa/Tunis"
}

export async function priceVisit(tx: Tx, visitId: string) {
  const { rows } = await tx.execute<{ id: string; unit: string; quantity: number; base:string|null; category:string|null
    product:string|null; name:string; options:{name:string}[] }>(sql`
    SELECT i.id,i.unit_price_millimes::text AS unit,i.quantity,i.product_id_snapshot AS product,
      i.product_name_snapshot AS name,i.option_snapshots AS options,x.base,x.category
    FROM dine_in_order_items i LEFT JOIN reward_items x ON x.line_id=i.id
    JOIN dine_in_orders o ON i.order_id=o.id WHERE o.visit_id=${visitId} AND o.status='completed' ORDER BY i.id`)
  const items = rows.map(r => ({ ...r, unit: Number(r.unit), extras:r.base===null ? 0 : Number(r.unit)-Number(r.base) }))
  // Serialize with earning and compensation without blocking member FK checks.
  await tx.execute(sql`SELECT m.id FROM members m JOIN visit_members vm ON vm.member_id=m.id
    WHERE vm.visit_id=${visitId} FOR NO KEY UPDATE OF m`)
  const { rows: [terms] } = await tx.execute<{ member: string | null; policy: string; tier: string; bps: number }>(sql`
    SELECT vm.member_id AS member,p.policy,t.id AS tier,rate.bps FROM table_visits v
    JOIN visit_policies p ON p.visit_id=v.id LEFT JOIN visit_members vm ON vm.visit_id=v.id
    JOIN tier_versions t ON t.policy=p.policy AND t.rank=level_rank(vm.member_id,p.policy,v.created_at)
    JOIN tier_versions rate ON rate.id=level_rate(vm.member_id,t.id,v.created_at)
    WHERE v.id=${visitId}`)
  if (!terms) throw new ApiError("unavailable",503)
  const discounted = quote(items,{kind:"percent",bps:terms.bps})
  const offer = terms.member && discounted.discount ? {
    tier: terms.tier, gross: discounted.gross, discount: discounted.discount, net: discounted.net,
    lines: discounted.lines.map(({id, discount, net}) => ({id, discount, net})),
  } : null
  const awards = terms.member ? await wallet(tx,terms.member,visitId) : []
  const choices = awards.flatMap(row => {
    const submitted = row.visit===visitId
    if (!submitted && row.state!=="available" && row.state!=="restored") return []
    const targets = row.value===null ? items.filter(i=>i.base!==null && (!submitted || i.id===row.line)) : [null]
    return targets.flatMap(item=>{
      const bill = rewardQuote(items,row,item?.id)
      if (!bill) return []
      const key=createHash("sha256").update(JSON.stringify([visitId,row.id,item?.id,submitted])).digest("hex")
      return [{key, submitted, reward:publicAward(row), bill, line:item?.id,
        name:item?.name, quantity:item?.quantity, unit:item?.unit, options:item?.options.map(o=>o.name)}]
    })
  })
  return { terms, items, discounted, offer, choices }
}

export async function recordClose(tx: Tx, priced: Awaited<ReturnType<typeof priceVisit>>, close: {
  visitId: string; commandId: string; revision: number; billRevision: number; now: number; zone: string
  paymentId: string | null; tier: string | null; choice?: string; unpaid: boolean
}) {
  const { visitId, commandId, revision, billRevision, now, zone, paymentId, tier, unpaid } = close
  const { terms, items, discounted } = priced
  const chosen = priced.choices.find(c=>c.key===close.choice)
  const bill = chosen?.bill ?? (tier ? discounted : quote(items))
  if (chosen && !chosen.submitted)
    await tx.execute(sql`INSERT INTO reward_selections(id,created_at,award,visit_id,line_id,token,action)
      VALUES(gen_random_uuid(),${now},${chosen.reward.id},${visitId},${chosen.line??null},${commandId},'consume')`)
  const kind = paymentId ? "paid" : unpaid ? "unpaid" : tier || chosen ? "discounted" : "zero"
  await tx.execute(sql`INSERT INTO visit_settlements(visit_id,command_id,revision,bill_revision,member_id,
    payment_id,kind,created_at,zone,local_date,policy,tier,award,tender,unresolved,gross,eligible,discount,net)
    VALUES (${visitId},${commandId},${revision},${billRevision},${terms.member},${paymentId},
    CASE WHEN (SELECT bool_and(status='rejected') FROM dine_in_orders WHERE visit_id=${visitId}) THEN 'rejected' ELSE ${kind} END,
    ${now},${zone},(to_timestamp(${now}::numeric/1000) AT TIME ZONE ${zone})::date,${terms.policy},${tier},${chosen?.reward.id??null},
    ${paymentId ? bill.net : 0},${unpaid ? bill.gross : 0},${bill.gross},${bill.eligible},${bill.discount},${bill.net})`)
  const proof = bill.lines.map(({id,...line},i) => ({
    ...line, visitId, lineId:id, quantity:items[i].quantity, unit:items[i].unit,
  }))
  // Keep proof batches below the PostgreSQL bind parameter ceiling.
  for (let i = 0; i < proof.length; i += 500)
    await tx.insert(settlementLines).values(proof.slice(i,i+500))
}

// Internal full correction only. The database also compensates authorized imports.
export function reversePayment(cookie: string | null, key: string, payment: string, amount: number, reason: string) {
  if (!reason.trim() || !Number.isSafeInteger(amount) || amount <= 0) throw new ApiError("invalid_request",400)
  return runStaffCommand({
    cookie, key, operation:"staff.reverse", targetKind:"payment", reason:reason.trim(), canonical:[payment,amount],
    async authorize() {},
    async execute(tx,commandId,deviceId) {
      const { rows } = await tx.execute<{id:string}>(sql`SELECT id FROM payments WHERE id=${payment} AND amount_millimes=${amount} FOR UPDATE`)
      if (!rows.length) throw new ApiError("bill_changed",409)
      await tx.execute(sql`SELECT m.id FROM members m JOIN visit_settlements s ON s.member_id=m.id
        WHERE s.payment_id=${payment} FOR NO KEY UPDATE OF m`)
      if ((await tx.execute<{id:string}>(sql`SELECT id FROM payment_reversals WHERE payment_id=${payment}`)).rows.length)
        throw new ApiError("bill_changed",409)
      await authorizeStaff(tx,cookie)
      await tx.insert(paymentReversals).values({id:randomUUID(),commandId,deviceId,createdAt:Date.now(),
        paymentId:payment,amountMillimes:amount,reason:reason.trim()})
      return {resourceId:payment,revision:1,status:200}
    },
  })
}
