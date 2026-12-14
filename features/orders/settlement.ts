import "server-only"
import { randomUUID } from "node:crypto"
import { eq, sql } from "drizzle-orm"
import { participantCredentials, payments, restaurantTables, tableVisits, visitParticipants, visitTables } from "../../db/schema"
import type { DatabaseTransaction } from "../../db/transaction"
import { ApiError } from "../../lib/api-error"
import { authorizeStaff } from "../admin/auth/staff"
import { runStaffCommand } from "../admin/operations/commands"
import { invalidateStaff } from "../realtime/outbox"
import { isRestaurantTableId } from "../tables/table-operations"
import { lockSeat, stale } from "./ownership"
import { checkedMillimes, ledger, readBill } from "./session"

async function ensureUnpaid(tx: DatabaseTransaction, visitId: string) {
  const [existing] = await tx.select({ id: payments.id }).from(payments).where(eq(payments.visitId, visitId)).limit(1)
  if (existing) stale()
}

export async function reviewSettlement(tx: DatabaseTransaction, tableId: string, page: number) {
  const { table, active } = await lockSeat(tx, { tableId })
  if (!active) return null
  const { visit } = active
  await ensureUnpaid(tx, visit.id)
  const summary = await ledger(tx, visit)
  return {
    tableId, label: table.label, generation: String(table.generation), expectedRevision: String(visit.revision), visitId: visit.id,
    outstanding: summary.accepted, unfinished: summary.unfinished, eligible: summary.unfinished === 0,
    ...await readBill(tx, visit, false, page, summary),
  }
}

// History is keyed by the closed visit. Never follow a table to its next party.
export async function settlementHistory(tx: DatabaseTransaction, visitId: string, page: number) {
  const [visit] = await tx.select().from(tableVisits).where(eq(tableVisits.id, visitId))
  if (!visit || visit.closedAt === null) throw new ApiError("not_found", 404)
  const rows = await tx.execute<{ tableId: string; label: string; method: string | null; paidAt: string | null;
    amount: string | null; collected: string }>(sql`
    SELECT o.table_id AS "tableId", o.table_label_snapshot AS label, p.method, p.created_at::text AS "paidAt",
      p.amount_millimes::text AS amount, (coalesce(p.amount_millimes,0)-coalesce(r.amount_millimes,0))::text AS collected
    FROM dine_in_orders o LEFT JOIN payments p ON p.visit_id=o.visit_id
    LEFT JOIN payment_reversals r ON r.payment_id=p.id
    WHERE o.visit_id=${visitId} ORDER BY o.created_at,o.id LIMIT 1`)
  const row = rows.rows[0]
  if (!row) throw new ApiError("not_found", 404)
  return {
    visitId, closedAt: visit.closedAt, tableId: row.tableId, label: row.label,
    outcome: visit.state === "exceptional" ? "unpaid" : row.method ? "paid" : "zero",
    method: row.method, paidAt: row.paidAt === null ? null : Number(row.paidAt), reason: visit.reason,
    outstanding: visit.unresolvedMillimes ?? 0, collected: checkedMillimes(row.collected),
    finalAmount: row.amount === null ? visit.unresolvedMillimes ?? 0 : checkedMillimes(row.amount),
    ...await readBill(tx, visit, false, page),
  }
}

function positive(value: unknown) {
  return typeof value === "string" && /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value))
}

export function settle(cookie: string | null, key: string | null, body: unknown) {
  if (!body || typeof body !== "object") throw new ApiError("invalid_request", 400)
  const { tableId, visitId, generation, expectedRevision, billRevision, amount, confirmed, outcome, method, reason } =
    body as Record<string, unknown>
  const fields = Object.keys(body).length
  if (typeof tableId !== "string" || !isRestaurantTableId(tableId) ||
      typeof visitId !== "string" || !isRestaurantTableId(visitId) ||
      !positive(generation) || !positive(expectedRevision) || !positive(billRevision) || confirmed !== true ||
      typeof amount !== "number" || !Number.isSafeInteger(amount) || amount < 0 ||
      !(outcome === "paid" && fields === 9 && (method === "cash" || method === "card" || method === "other") ||
        outcome === "unpaid" && fields === 9 && typeof reason === "string" && reason.trim() ||
        outcome === "zero" && fields === 8)) throw new ApiError("invalid_request", 400)
  const paymentMethod = typeof method === "string" ? method : null
  return runStaffCommand({
    cookie, key, operation: "staff.settle", targetKind: "visit",
    reason: typeof reason === "string" ? reason.trim() : undefined,
    canonical: [tableId, visitId, String(generation), String(expectedRevision), String(billRevision), amount, outcome, paymentMethod],
    // Singleton staff can replay a receipt even after release. Only fresh writes lock the active seat.
    async authorize() {},
    async execute(tx, commandId, deviceId) {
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
      if (amount !== summary.accepted || (outcome === "zero") !== (amount === 0))
        throw new ApiError("bill_changed", 409)
      // The command already holds both staff locks. Check absolute expiry again
      // after waiting on the table and validating the complete ledger.
      await authorizeStaff(tx, cookie)
      const now = Date.now()
      if (paymentMethod) {
        const paymentId = randomUUID()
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
