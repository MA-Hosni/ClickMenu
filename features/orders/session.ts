import "server-only"
import { randomUUID } from "node:crypto"
import { and, eq, inArray, sql } from "drizzle-orm"
import type { DatabaseTransaction } from "../../db/transaction"
import { dineInOrders, dineInOrderItems, orderItemEvents, orderItemFulfillments, tableVisits } from "../../db/schema"
import { ApiError } from "../../lib/api-error"
import { runCommand } from "../admin/operations/commands"
import { lockSeat, requireOwner, stale, type CheckoutProof } from "./ownership"

type Visit = typeof tableVisits.$inferSelect

export function checkedMillimes(value: string) {
  if (!/^\d+$/.test(value)) throw new ApiError("unavailable", 503)
  const amount = Number(value)
  if (!Number.isSafeInteger(amount) || amount < 0) throw new ApiError("unavailable", 503)
  return amount
}

// Caller holds the visit lock. Aggregate the entire ledger, then load only the
// requested detail page. Missing lines, duplicate groups and drift fail closed.
export async function readBill(tx: DatabaseTransaction, visit: Visit, owner: boolean, page: number) {
  const result = await tx.execute<{ accepted: string; pending: string; valid: boolean; count: number }>(sql`
    WITH lines AS (
      SELECT o.id, o.status, i.line_subtotal_millimes AS amount, f.state,
        (i.id IS NOT NULL AND i.visit_id IS NOT DISTINCT FROM o.visit_id
          AND f.id IS NOT NULL AND f.quantity=i.quantity
          AND i.unit_price_millimes::numeric*i.quantity=i.line_subtotal_millimes
          AND count(*) OVER (PARTITION BY i.id)=1
          AND f.state=CASE WHEN o.status='completed' THEN 'served' ELSE o.status END) AS valid
      FROM dine_in_orders o LEFT JOIN dine_in_order_items i ON i.order_id=o.id
      LEFT JOIN order_item_fulfillments f ON f.line_id=i.id WHERE o.visit_id=${visit.id}
    )
    SELECT count(DISTINCT id)::int AS count, bool_and(valid) AS valid,
      coalesce(sum(amount) FILTER (WHERE state IN ('confirmed','preparing','served')),0)::text AS accepted,
      coalesce(sum(amount) FILTER (WHERE state='pending'),0)::text AS pending FROM lines
  `)
  const summary = result.rows[0]
  if (!summary.valid) throw new ApiError("unavailable", 503)
  const offset = page * 10
  if (offset >= summary.count) stale()
  const orders = await tx.select({
    id: dineInOrders.id, time: dineInOrders.createdAt, status: dineInOrders.status, revision: dineInOrders.revision,
  }).from(dineInOrders).where(eq(dineInOrders.visitId, visit.id))
    .orderBy(dineInOrders.createdAt, dineInOrders.id).limit(10).offset(offset)
  const lines = await tx.select({
    order: dineInOrderItems.orderId, name: dineInOrderItems.productNameSnapshot,
    quantity: dineInOrderItems.quantity, unit: dineInOrderItems.unitPriceMillimes,
    total: dineInOrderItems.lineSubtotalMillimes, options: dineInOrderItems.optionSnapshots,
  }).from(dineInOrderItems).where(inArray(dineInOrderItems.orderId, orders.map(o => o.id)))
    .orderBy(dineInOrderItems.lineNumber)
  return {
    billRevision: String(visit.billRevision), requested: visit.requestedAt !== null,
    accepted: checkedMillimes(summary.accepted), pending: checkedMillimes(summary.pending), count: summary.count, page,
    rounds: orders.map((order, index) => {
      const items = lines.filter(line => line.order === order.id).map(line => ({
        name: line.name, quantity: line.quantity, unit: line.unit, total: line.total,
        options: line.options.map(option => {
          if (typeof option.name !== "string" || !Number.isSafeInteger(option.priceAdjustmentMillimes))
            throw new ApiError("unavailable", 503)
          return { name: option.name, price: option.priceAdjustmentMillimes }
        }),
      }))
      return {
        number: offset + index + 1, time: order.time, status: order.status, items,
        total: checkedMillimes(String(items.reduce((sum, line) => sum + BigInt(line.total), BigInt(0)))),
        ...(owner && order.status === "pending" ? { cancel: { ticket: order.id, revision: String(order.revision) } } : {}),
      }
    }),
  }
}

type Action = { action: "request" } | { action: "cancel"; ticket: string; revision: string }

export async function ownerCommand(qrHash: string, proof: CheckoutProof, key: string | null, input: Action) {
  let visit: Visit
  let deviceRef: string
  const result = await runCommand({
    key, operation: "customer." + input.action, targetKind: input.action === "cancel" ? "order" : "visit",
    canonical: [qrHash, proof.claim, ...(input.action === "cancel" ? [input.ticket, input.revision] : [])],
    async execute(tx, commandId) {
      const now = Date.now()
      const revision = visit.revision + 1
      if (input.action === "request") {
        if (visit.requestedAt !== null)
          return { resourceId: visit.id, revision: visit.revision, status: 200, unchanged: true }
        await tx.update(tableVisits).set({ requestedAt: now, requestedBy: deviceRef, revision, lastActivityAt: now })
          .where(eq(tableVisits.id, visit.id))
        return { resourceId: visit.id, revision, status: 200 }
      }
      const [ticket] = await tx.select({ revision: dineInOrders.revision, status: dineInOrders.status })
        .from(dineInOrders).where(and(eq(dineInOrders.id, input.ticket), eq(dineInOrders.visitId, visit.id))).for("update")
      if (!ticket || ticket.status !== "pending" || String(ticket.revision) !== input.revision) stale()
      const lines = await tx.select({ id: dineInOrderItems.id, quantity: dineInOrderItems.quantity })
        .from(dineInOrderItems).where(eq(dineInOrderItems.orderId, input.ticket)).orderBy(dineInOrderItems.id).for("update")
      if (!lines.length) stale()
      const groups = await tx.select().from(orderItemFulfillments)
        .where(inArray(orderItemFulfillments.lineId, lines.map(l => l.id)))
        .orderBy(orderItemFulfillments.lineId, orderItemFulfillments.id).for("update")
      if (groups.length !== lines.length || groups.some((g, i) =>
        g.state !== "pending" || g.lineId !== lines[i].id || g.quantity !== lines[i].quantity)) stale()
      await tx.update(orderItemFulfillments).set({
        state: "cancelled", revision: sql`revision + 1`, changedAt: now,
      }).where(inArray(orderItemFulfillments.id, groups.map(g => g.id)))
      await tx.insert(orderItemEvents).values(groups.map(g => ({
        id: randomUUID(), lineId: g.lineId, fulfillmentId: g.id, quantity: g.quantity,
        fromState: "pending", toState: "cancelled", actorRef: deviceRef, commandId, createdAt: now,
      })))
      await tx.update(dineInOrders).set({ status: "cancelled", revision: ticket.revision + 1, updatedAt: now })
        .where(eq(dineInOrders.id, input.ticket))
      await tx.update(tableVisits).set({ revision, billRevision: visit.billRevision + 1, lastActivityAt: now })
        .where(eq(tableVisits.id, visit.id))
      return { resourceId: input.ticket, revision: ticket.revision + 1, status: 200 }
    },
  }, "customer:" + proof.claim, async tx => {
    const active = requireOwner(await lockSeat(tx, { qrHash }), proof)
    visit = active.visit
    deviceRef = active.credential.id
    return { actorKind: "guest", actorScope: JSON.stringify([visit.id, deviceRef]), deviceRef }
  })
  return { revision: result.revision }
}
