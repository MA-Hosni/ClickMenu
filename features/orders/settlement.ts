import "server-only"
import { randomUUID } from "node:crypto"
import { eq, sql, type SQL } from "drizzle-orm"
import { participantCredentials, payments, restaurantTables, tableVisits, visitParticipants, visitTables } from "../../db/schema"
import type { DatabaseTransaction } from "../../db/transaction"
import { ApiError } from "../../lib/api-error"
import { authorizeStaff } from "../admin/auth/staff"
import { runStaffCommand } from "../admin/operations/commands"
import { lockCalendar, priceVisit, recordClose } from "../loyalty/accounting"
import { invalidateStaff } from "../realtime/outbox"
import { isRestaurantTableId } from "../tables/table-operations"
import { reviewMember } from "./cashier-member"
import { lockSeat, stale } from "./ownership"
import { checkedMillimes, ledger, readBill } from "./session"

async function ensureUnpaid(tx: DatabaseTransaction, visitId: string) {
  const [existing] = await tx.select({ id: payments.id }).from(payments).where(eq(payments.visitId, visitId)).limit(1)
  if (existing) stale()
}

export async function reviewSettlement(tx: DatabaseTransaction, tableId: string, page: number) {
  const zone = await lockCalendar(tx)
  const { table, active } = await lockSeat(tx, { tableId })
  if (!active) return null
  const { visit } = active
  await ensureUnpaid(tx, visit.id)
  const summary = await ledger(tx, visit)
  const priced = !summary.unfinished ? await priceVisit(tx, visit.id) : null
  return {
    zone, offer: priced?.offer ?? null,
    rewards: priced?.choices.map(({key,submitted,reward,name,quantity,unit,options,bill})=>({
      key,submitted,reward,name,quantity,unit,options,gross:bill.gross,discount:bill.discount,net:bill.net,
    })) ?? [],
    membership: await reviewMember(tx, visit.id),
    tableId, label: table.label, generation: String(table.generation), expectedRevision: String(visit.revision), visitId: visit.id,
    outstanding: summary.accepted, unfinished: summary.unfinished, eligible: summary.unfinished === 0,
    ...await readBill(tx, visit, false, page, summary),
  }
}

// The list and protected detail share the snapshot and reversal accounting.
// Never join payment amounts to ticket lines or follow today's table label.
export type ClosedRow = {
  visitId: string; closedAt: string; tableId: string; label: string; outcome: "paid" | "zero" | "unpaid"
  kind: "paid" | "unpaid" | "zero" | "rejected" | "discounted"
  rewardOrigin: "stamp" | "birthday" | "manual" | "campaign" | "points" | null
  gross: string; discount: string; tender: string; reversed: string; zone: string
  method: string | null; paidAt: string | null; outstanding: string; collected: string; finalAmount: string
}

export function closedSessions(filter: SQL) {
  return sql`
    SELECT v.id AS "visitId", v.closed_at AS "closedAt", o.table_id AS "tableId",
      o.table_label_snapshot AS label,
      (SELECT origin FROM issued_rewards WHERE id=s.award) AS "rewardOrigin",
      coalesce(s.kind,CASE WHEN v.state='exceptional' THEN 'unpaid' WHEN p.amount IS NULL THEN 'zero' ELSE 'paid' END) AS kind,
      coalesce(s.zone,'Africa/Tunis') AS zone,
      coalesce(s.gross,p.amount,v.unresolved_millimes,0)::text AS gross, coalesce(s.discount,0)::text AS discount,
      coalesce(p.amount,0)::text AS tender, coalesce(p.amount-p.collected,0)::text AS reversed,
      CASE WHEN v.state='exceptional' THEN 'unpaid' WHEN p.amount IS NULL THEN 'zero' ELSE 'paid' END AS outcome,
      p.method, p.paid_at AS "paidAt", coalesce(v.unresolved_millimes,0)::text AS outstanding,
      CASE WHEN v.state='exceptional' THEN '0' ELSE coalesce(p.collected,0)::text END AS collected,
      coalesce(p.amount,v.unresolved_millimes,0)::text AS "finalAmount"
    FROM table_visits v LEFT JOIN visit_settlements s ON s.visit_id=v.id
    CROSS JOIN LATERAL (
      SELECT table_id, table_label_snapshot FROM dine_in_orders
      WHERE visit_id=v.id ORDER BY created_at,id LIMIT 1
    ) o
    CROSS JOIN LATERAL (
      SELECT sum(p.amount_millimes) AS amount, sum(p.amount_millimes-coalesce(r.amount_millimes,0)) AS collected,
        max(p.method) AS method, max(p.created_at) AS paid_at
      FROM payments p LEFT JOIN payment_reversals r ON r.payment_id=p.id WHERE p.visit_id=v.id
    ) p
    WHERE v.closed_at IS NOT NULL AND ${filter}
  `
}

export function closedSummary(row: ClosedRow) {
  return {
    ...row, closedAt: Number(row.closedAt), paidAt: row.paidAt === null ? null : Number(row.paidAt),
    gross: checkedMillimes(row.gross), discount: checkedMillimes(row.discount),
    tender: checkedMillimes(row.tender), reversed: checkedMillimes(row.reversed),
    outstanding: checkedMillimes(row.outstanding), collected: checkedMillimes(row.collected),
    finalAmount: checkedMillimes(row.finalAmount),
  }
}

export async function settlementHistory(tx: DatabaseTransaction, visitId: string, page: number) {
  const [visit] = await tx.select().from(tableVisits).where(eq(tableVisits.id, visitId))
  if (!visit || visit.closedAt === null) throw new ApiError("not_found", 404)
  const { rows } = await tx.execute<ClosedRow>(closedSessions(sql`v.id=${visitId}`))
  if (!rows[0]) throw new ApiError("not_found", 404)
  return { ...closedSummary(rows[0]), reason: visit.reason, ...await readBill(tx, visit, false, page) }
}

function positive(value: unknown) {
  return typeof value === "string" && /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value))
}

export function settle(cookie: string | null, key: string | null, body: unknown) {
  if (!body || typeof body !== "object") throw new ApiError("invalid_request", 400)
  const { tableId, visitId, generation, expectedRevision, billRevision, amount, confirmed, outcome, method, reason } =
    body as Record<string, unknown>
  const { tier, choice, gross, discount, remove } = body as Record<string, unknown>
  if (choice!==undefined && (tier!==undefined || typeof choice!=="string" || !/^[a-f0-9]{64}$/.test(choice)))
    throw new ApiError("invalid_request",400)
  const applied = tier !== undefined || choice !== undefined
  if (applied && (typeof (tier ?? choice) !== "string" || !(tier ?? choice) || typeof gross !== "number" || !Number.isSafeInteger(gross) ||
      typeof discount !== "number" || !Number.isSafeInteger(discount) || discount <= 0 || gross - discount !== amount ||
      (outcome !== "paid" && outcome !== "discounted"))) throw new ApiError("invalid_request",400)
  if (remove !== undefined && (applied || outcome !== "paid" || typeof remove !== "string" || !/^[a-f0-9]{64}$/.test(remove)))
    throw new ApiError("invalid_request",400)
  const fields = Object.keys(body).length - (applied ? 3 : remove ? 1 : 0)
  if (typeof tableId !== "string" || !isRestaurantTableId(tableId) ||
      typeof visitId !== "string" || !isRestaurantTableId(visitId) ||
      !positive(generation) || !positive(expectedRevision) || !positive(billRevision) || confirmed !== true ||
      typeof amount !== "number" || !Number.isSafeInteger(amount) || amount < 0 ||
      !(outcome === "paid" && fields === 9 && (method === "cash" || method === "card" || method === "other") ||
        outcome === "unpaid" && fields === 9 && typeof reason === "string" && reason.trim() ||
        (outcome === "zero" || outcome === "discounted" && applied) && fields === 8)) throw new ApiError("invalid_request", 400)
  const paymentMethod = typeof method === "string" ? method : null
  return runStaffCommand({
    cookie, key, operation: "staff.settle", targetKind: "visit",
    reason: typeof reason === "string" ? reason.trim() : undefined,
    canonical: [tableId, visitId, String(generation), String(expectedRevision), String(billRevision), amount, outcome, paymentMethod,
      ...(remove ? ["remove",remove as string] : choice ? ["reward",choice as string,gross as number,discount as number] : applied ? [tier as string,gross as number,discount as number] : [])],
    // Singleton staff can replay a receipt even after release. Only fresh writes lock the active seat.
    async authorize() {},
    async execute(tx, commandId, deviceId) {
      const zone = await lockCalendar(tx)
      const { table, active } = await lockSeat(tx, { tableId })
      if (!active || active.visit.id !== visitId || String(table.generation) !== generation) stale()
      const { visit, assignment, slot, credential } = active
      if (String(visit.billRevision) !== billRevision) throw new ApiError("bill_changed", 409)
      if (String(visit.revision) !== expectedRevision) stale()
      await tx.execute(sql`SELECT id FROM dine_in_orders WHERE visit_id=${visitId} ORDER BY id FOR UPDATE`)
      await tx.execute(sql`SELECT id FROM dine_in_order_items WHERE visit_id=${visitId} ORDER BY id FOR UPDATE`)
      await tx.execute(sql`SELECT f.id FROM order_item_fulfillments f JOIN dine_in_order_items i ON i.id=f.line_id
        WHERE i.visit_id=${visitId} ORDER BY f.line_id,f.id FOR UPDATE OF f`)
      await ensureUnpaid(tx, visitId)
      const summary = await ledger(tx, visit)
      if (summary.unfinished) throw new ApiError("unfinished_items", 409)
      const priced = await priceVisit(tx,visitId)
      const selected = priced.choices.find(c=>c.key===choice)?.bill
      if (priced.discounted.gross !== summary.accepted ||
          (!applied && outcome!=="unpaid" && priced.choices.find(c=>c.submitted)?.key !== remove) ||
          (choice ? !selected || gross!==selected.gross || discount!==selected.discount || amount!==selected.net :
          applied ? !priced.offer || tier !== priced.offer.tier || gross !== priced.offer.gross ||
            discount !== priced.offer.discount || amount !== priced.offer.net : amount !== summary.accepted) ||
          (outcome === "zero" || outcome === "discounted") !== (amount === 0))
        throw new ApiError("bill_changed", 409)
      // The command already holds both staff locks. Check absolute expiry again
      // after waiting on the table and validating the complete ledger.
      await authorizeStaff(tx, cookie)
      const now = Date.now()
      const paymentId = paymentMethod ? randomUUID() : null
      if (paymentMethod && paymentId) {
        await tx.insert(payments).values({
          id: paymentId, createdAt: now, visitId, commandId, deviceId, amountMillimes: amount,
          billRevision: visit.billRevision, method: paymentMethod, itemCount: summary.allocations,
        })
        // Use the same immutable lines as the ledger, including free items. D02
        // also checks the row count, amount and allocation quantities at commit.
        await tx.execute(sql`INSERT INTO payment_items
          (id,created_at,visit_id,payment_id,line_id,quantity,unit_millimes,total_millimes,snapshot)
          SELECT gen_random_uuid()::text,${now},i.visit_id,${paymentId},i.id,i.quantity,
            i.unit_price_millimes,i.line_subtotal_millimes,to_jsonb(i)
          FROM dine_in_order_items i JOIN dine_in_orders o ON o.id=i.order_id
          WHERE o.visit_id=${visitId} AND o.status='completed' ORDER BY i.id`)
      }
      await recordClose(tx,priced,{ visitId,commandId,revision:visit.revision,billRevision:visit.billRevision,
        paymentId,now,zone,choice:typeof choice==="string"?choice:undefined,tier:typeof tier === "string" ? tier : null,unpaid:outcome === "unpaid" })
      const revision = visit.revision + 1
      await tx.update(tableVisits).set({
        state: outcome === "unpaid" ? "exceptional" : "closed", orderingGate: "locked",
        closedAt: now, lastActivityAt: now, revision, billRevision: visit.billRevision + 1,
        ...(typeof reason === "string" ? { closureKind: "other", reason: reason.trim(), unresolvedMillimes: amount } : {}),
      }).where(eq(tableVisits.id, visitId))
      if (credential) await tx.update(participantCredentials).set({ revokedAt: now }).where(eq(participantCredentials.id, credential.id))
      await tx.update(visitParticipants).set({ revokedAt: now }).where(eq(visitParticipants.id, slot.id))
      await tx.update(visitTables).set({ releasedAt: now }).where(eq(visitTables.id, assignment.id))
      await tx.update(restaurantTables).set({ occupancyGeneration: table.generation + 1 }).where(eq(restaurantTables.id, tableId))
      await invalidateStaff(tx, visitId, revision)
      return { resourceId: visitId, revision, status: 200 }
    },
  })
}
